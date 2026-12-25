use crate::auth::{sign_token, verify_token};
use crate::model::{
    ClusterEvent, ClusterGatewayResponse, ClusterOverview, GatewayActionResponse, LogsResponse,
    MetricsHistoryResponse, NamespaceSummary, NodeGatewayStatus, NodeInfo, NodeMetricPoint,
    NodeTarget, PodActionResponse, PodInfo, ServerConfig, ServiceSpec, WorkloadActionResponse,
};
use axum::{
    async_trait,
    extract::{FromRequestParts, Path, Query, State},
    http::{request::Parts, HeaderMap, StatusCode},
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, VecDeque};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tower_http::services::{ServeDir, ServeFile};

const MAX_METRIC_POINTS: usize = 60;
const MAX_SERVER_EVENTS: usize = 200;

#[derive(Clone)]
struct ServerState {
    cfg: Arc<ServerConfig>,
    http: reqwest::Client,
    metrics_history: Arc<RwLock<HashMap<String, VecDeque<NodeMetricPoint>>>>,
    server_events: Arc<RwLock<VecDeque<ClusterEvent>>>,
}

struct AuthUser {
    username: String,
}

#[async_trait]
impl FromRequestParts<ServerState> for AuthUser {
    type Rejection = (StatusCode, String);

    async fn from_request_parts(
        parts: &mut Parts,
        state: &ServerState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| (StatusCode::UNAUTHORIZED, "missing authorization header".to_string()))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or_else(|| (StatusCode::UNAUTHORIZED, "invalid bearer token".to_string()))?;

        let username = verify_token(token, &state.cfg.auth_secret)
            .map_err(|e| (StatusCode::UNAUTHORIZED, e))?;

        Ok(AuthUser { username })
    }
}

#[derive(Deserialize)]
struct LoginRequest {
    key: String,
}

#[derive(Serialize)]
struct LoginResponse {
    token: String,
    username: String,
}

#[derive(Serialize)]
struct MeResponse {
    username: String,
}

#[derive(Deserialize)]
struct LogsQuery {
    lines: Option<usize>,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

async fn push_server_event(events: &RwLock<VecDeque<ClusterEvent>>, ev: ClusterEvent) {
    let mut guard = events.write().await;
    guard.push_front(ev);
    while guard.len() > MAX_SERVER_EVENTS {
        guard.pop_back();
    }
}

pub async fn run_server(cfg: ServerConfig) -> Result<(), Box<dyn std::error::Error>> {
    let bind_addr = cfg.bind_addr.clone();
    let web_dir = cfg.web_dir.clone();

    let state = ServerState {
        cfg: Arc::new(cfg),
        http: reqwest::Client::builder()
            .timeout(Duration::from_secs(4))
            .build()?,
        metrics_history: Arc::new(RwLock::new(HashMap::new())),
        server_events: Arc::new(RwLock::new(VecDeque::with_capacity(MAX_SERVER_EVENTS))),
    };

    // Background metrics collector (15s interval)
    let collector_state = state.clone();
    tokio::spawn(async move {
        run_metrics_collector(collector_state).await;
    });

    let spa_service =
        ServeDir::new(&web_dir).fallback(ServeFile::new(format!("{web_dir}/index.html")));

    let app = Router::new()
        .route("/api/health", get(handle_health))
        .route("/api/login", post(handle_login))
        .route("/api/me", get(handle_me))
        .route("/api/cluster/overview", get(handle_overview))
        .route("/api/pods/:node/:name/:action", post(handle_pod_action))
        .route("/api/pods/:node/:name/logs", get(handle_pod_logs))
        // K8s-aligned v1 APIs
        .route("/api/v1/namespaces", get(handle_namespaces))
        .route("/api/v1/nodes/:node/workloads", post(handle_register_workload))
        .route("/api/v1/nodes/:node/workloads/:name", delete(handle_delete_workload))
        .route("/api/v1/events", get(handle_events))
        .route("/api/v1/metrics/history", get(handle_metrics_history))
        .route("/api/cluster/gateway", get(handle_cluster_gateway))
        .route("/api/nodes/:node/cert/renew", post(handle_node_cert_renew))
        .route("/api/nodes/:node/security/harden", post(handle_node_security_harden))
        .fallback_service(spa_service)
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    println!("mesh-control-plane server listening on {bind_addr} (web_dir={web_dir})");
    axum::serve(listener, app).await?;
    Ok(())
}

async fn run_metrics_collector(state: ServerState) {
    let mut ticker = tokio::time::interval(Duration::from_secs(15));
    loop {
        ticker.tick().await;
        let ts = now_secs();
        let mut handles = Vec::with_capacity(state.cfg.nodes.len());
        for target in state.cfg.nodes.iter().cloned() {
            let http = state.http.clone();
            handles.push(tokio::spawn(async move { fetch_node_info_only(http, target).await }));
        }

        let mut points = Vec::with_capacity(handles.len());
        for h in handles {
            if let Ok(info) = h.await {
                points.push((
                    info.name.clone(),
                    NodeMetricPoint {
                        timestamp: ts,
                        load_1m: info.load_1m,
                        mem_used_mb: info.mem_used_mb,
                        mem_total_mb: info.mem_total_mb,
                        online: info.online,
                    },
                ));
            }
        }

        let mut guard = state.metrics_history.write().await;
        for (node_name, pt) in points {
            let q = guard
                .entry(node_name)
                .or_insert_with(|| VecDeque::with_capacity(MAX_METRIC_POINTS));
            q.push_back(pt);
            while q.len() > MAX_METRIC_POINTS {
                q.pop_front();
            }
        }
    }
}

async fn fetch_node_info_only(http: reqwest::Client, target: NodeTarget) -> NodeInfo {
    let base = target.agent_url.trim_end_matches('/');
    match http
        .get(format!("{base}/agent/info"))
        .header("X-Agent-Token", &target.agent_token)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => resp
            .json::<NodeInfo>()
            .await
            .unwrap_or_else(|e| offline_node(&target, format!("invalid info json: {e}"))),
        Ok(resp) => offline_node(&target, format!("agent info HTTP {}", resp.status())),
        Err(e) => offline_node(&target, format!("unreachable: {e}")),
    }
}

async fn handle_health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "ok": true }))
}

async fn handle_login(
    State(state): State<ServerState>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, (StatusCode, String)> {
    if req.key.is_empty() || req.key != state.cfg.access_key {
        return Err((StatusCode::UNAUTHORIZED, "invalid access key".to_string()));
    }
    let token = sign_token("admin", &state.cfg.auth_secret)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e))?;
    Ok(Json(LoginResponse {
        token,
        username: "admin".to_string(),
    }))
}

async fn handle_me(user: AuthUser) -> Json<MeResponse> {
    Json(MeResponse {
        username: user.username,
    })
}

async fn fetch_node_data(
    http: reqwest::Client,
    target: NodeTarget,
) -> (NodeInfo, Vec<PodInfo>) {
    let base = target.agent_url.trim_end_matches('/');
    let info_req = http
        .get(format!("{base}/agent/info"))
        .header("X-Agent-Token", &target.agent_token)
        .send();
    let pods_req = http
        .get(format!("{base}/agent/pods"))
        .header("X-Agent-Token", &target.agent_token)
        .send();

    let (info_res, pods_res) = tokio::join!(info_req, pods_req);

    let node_info = match info_res {
        Ok(resp) if resp.status().is_success() => match resp.json::<NodeInfo>().await {
            Ok(info) => info,
            Err(e) => offline_node(&target, format!("invalid info json: {e}")),
        },
        Ok(resp) => offline_node(&target, format!("agent info HTTP {}", resp.status())),
        Err(e) => offline_node(&target, format!("unreachable: {e}")),
    };

    let pods = match pods_res {
        Ok(resp) if resp.status().is_success() => {
            resp.json::<Vec<PodInfo>>().await.unwrap_or_default()
        }
        _ => Vec::new(),
    };

    (node_info, pods)
}

fn offline_node(target: &NodeTarget, err: String) -> NodeInfo {
    NodeInfo {
        name: target.name.clone(),
        role: target.role.clone(),
        vip: target.vip.clone(),
        online: false,
        hostname: target.name.clone(),
        uptime_sec: 0,
        load_1m: 0.0,
        mem_total_mb: 0,
        mem_used_mb: 0,
        mesh: None,
        error: Some(err),
    }
}

async fn handle_overview(
    _user: AuthUser,
    State(state): State<ServerState>,
) -> Json<ClusterOverview> {
    let mut handles = Vec::with_capacity(state.cfg.nodes.len());
    for target in state.cfg.nodes.iter().cloned() {
        let http = state.http.clone();
        handles.push(tokio::spawn(async move { fetch_node_data(http, target).await }));
    }

    let mut nodes = Vec::with_capacity(handles.len());
    let mut pods = Vec::new();
    for handle in handles {
        if let Ok((node, mut node_pods)) = handle.await {
            nodes.push(node);
            pods.append(&mut node_pods);
        }
    }

    Json(ClusterOverview {
        generated_at: now_secs(),
        nodes,
        pods,
    })
}

async fn handle_namespaces(
    _user: AuthUser,
    State(state): State<ServerState>,
) -> Json<Vec<NamespaceSummary>> {
    let mut handles = Vec::with_capacity(state.cfg.nodes.len());
    for target in state.cfg.nodes.iter().cloned() {
        let http = state.http.clone();
        handles.push(tokio::spawn(async move { fetch_node_data(http, target).await }));
    }

    let mut map: BTreeMap<String, NamespaceSummary> = BTreeMap::new();
    for handle in handles {
        if let Ok((_, node_pods)) = handle.await {
            for p in node_pods {
                let entry = map.entry(p.namespace.clone()).or_insert_with(|| NamespaceSummary {
                    name: p.namespace.clone(),
                    total_pods: 0,
                    running_pods: 0,
                    unhealthy_pods: 0,
                });
                entry.total_pods += 1;
                if p.status == "Running" {
                    entry.running_pods += 1;
                }
                if p.status == "CrashLoopBackOff" || p.probe_status == "Unhealthy" {
                    entry.unhealthy_pods += 1;
                }
            }
        }
    }

    Json(map.into_values().collect())
}

fn find_node<'a>(cfg: &'a ServerConfig, node_name: &str) -> Result<&'a NodeTarget, (StatusCode, String)> {
    cfg.nodes
        .iter()
        .find(|n| n.name == node_name)
        .ok_or_else(|| (StatusCode::NOT_FOUND, format!("node {node_name} not found")))
}

async fn handle_pod_action(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path((node, name, action)): Path<(String, String, String)>,
    _headers: HeaderMap,
) -> Result<Json<PodActionResponse>, (StatusCode, String)> {
    let target = find_node(&state.cfg, &node)?;
    let base = target.agent_url.trim_end_matches('/');
    let resp = state
        .http
        .post(format!("{base}/agent/pods/{name}/{action}"))
        .header("X-Agent-Token", &target.agent_token)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("agent unreachable: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            text,
        ));
    }

    let body = resp
        .json::<PodActionResponse>()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("invalid agent response: {e}")))?;

    let ts = now_secs();
    push_server_event(
        &state.server_events,
        ClusterEvent {
            id: format!("srv-{node}-{name}-{action}-{ts}"),
            timestamp: ts,
            node: node.clone(),
            namespace: "-".to_string(),
            involved_object: name.clone(),
            event_type: if action == "stop" { "Warning" } else { "Normal" }.to_string(),
            reason: format!("Pod{}", capitalize(&action)),
            message: body.message.clone(),
        },
    )
    .await;

    Ok(Json(body))
}

fn capitalize(s: &str) -> String {
    let mut c = s.chars();
    match c.next() {
        None => String::new(),
        Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
    }
}

async fn handle_pod_logs(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path((node, name)): Path<(String, String)>,
    Query(query): Query<LogsQuery>,
) -> Result<Json<LogsResponse>, (StatusCode, String)> {
    let target = find_node(&state.cfg, &node)?;
    let base = target.agent_url.trim_end_matches('/');
    let lines = query.lines.unwrap_or(100).clamp(10, 500);
    let resp = state
        .http
        .get(format!("{base}/agent/pods/{name}/logs?lines={lines}"))
        .header("X-Agent-Token", &target.agent_token)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("agent unreachable: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            text,
        ));
    }

    let body = resp
        .json::<LogsResponse>()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("invalid agent response: {e}")))?;
    Ok(Json(body))
}

async fn handle_register_workload(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path(node): Path<String>,
    Json(spec): Json<ServiceSpec>,
) -> Result<Json<WorkloadActionResponse>, (StatusCode, String)> {
    let target = find_node(&state.cfg, &node)?;
    let base = target.agent_url.trim_end_matches('/');
    let resp = state
        .http
        .post(format!("{base}/agent/workloads"))
        .header("X-Agent-Token", &target.agent_token)
        .json(&spec)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("agent unreachable: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            text,
        ));
    }

    let body = resp
        .json::<WorkloadActionResponse>()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("invalid agent response: {e}")))?;

    let ts = now_secs();
    push_server_event(
        &state.server_events,
        ClusterEvent {
            id: format!("srv-reg-{node}-{}-{ts}", body.name),
            timestamp: ts,
            node,
            namespace: spec.namespace,
            involved_object: body.name.clone(),
            event_type: "Normal".to_string(),
            reason: "WorkloadRegistered".to_string(),
            message: body.message.clone(),
        },
    )
    .await;

    Ok(Json(body))
}

async fn handle_delete_workload(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path((node, name)): Path<(String, String)>,
) -> Result<Json<WorkloadActionResponse>, (StatusCode, String)> {
    let target = find_node(&state.cfg, &node)?;
    let base = target.agent_url.trim_end_matches('/');
    let resp = state
        .http
        .delete(format!("{base}/agent/workloads/{name}"))
        .header("X-Agent-Token", &target.agent_token)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("agent unreachable: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            text,
        ));
    }

    let body = resp
        .json::<WorkloadActionResponse>()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("invalid agent response: {e}")))?;

    let ts = now_secs();
    push_server_event(
        &state.server_events,
        ClusterEvent {
            id: format!("srv-del-{node}-{name}-{ts}"),
            timestamp: ts,
            node,
            namespace: "-".to_string(),
            involved_object: name,
            event_type: "Normal".to_string(),
            reason: "WorkloadRemoved".to_string(),
            message: body.message.clone(),
        },
    )
    .await;

    Ok(Json(body))
}

async fn handle_events(
    _user: AuthUser,
    State(state): State<ServerState>,
) -> Json<Vec<ClusterEvent>> {
    let mut all_events: Vec<ClusterEvent> = state.server_events.read().await.iter().cloned().collect();

    let mut handles = Vec::with_capacity(state.cfg.nodes.len());
    for target in state.cfg.nodes.iter().cloned() {
        let http = state.http.clone();
        handles.push(tokio::spawn(async move {
            let base = target.agent_url.trim_end_matches('/');
            match http
                .get(format!("{base}/agent/events"))
                .header("X-Agent-Token", &target.agent_token)
                .send()
                .await
            {
                Ok(resp) if resp.status().is_success() => {
                    resp.json::<Vec<ClusterEvent>>().await.unwrap_or_default()
                }
                _ => Vec::new(),
            }
        }));
    }

    for h in handles {
        if let Ok(mut evs) = h.await {
            all_events.append(&mut evs);
        }
    }

    all_events.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    all_events.truncate(200);
    Json(all_events)
}

async fn handle_metrics_history(
    _user: AuthUser,
    State(state): State<ServerState>,
) -> Json<MetricsHistoryResponse> {
    let guard = state.metrics_history.read().await;
    let nodes = guard
        .iter()
        .map(|(k, v)| (k.clone(), v.iter().cloned().collect()))
        .collect();
    Json(MetricsHistoryResponse { nodes })
}

async fn handle_cluster_gateway(
    _user: AuthUser,
    State(state): State<ServerState>,
) -> Json<ClusterGatewayResponse> {
    let mut handles = Vec::with_capacity(state.cfg.nodes.len());
    for target in state.cfg.nodes.iter().cloned() {
        let http = state.http.clone();
        handles.push(tokio::spawn(async move {
            let base = target.agent_url.trim_end_matches('/');
            match http
                .get(format!("{base}/agent/gateway"))
                .header("X-Agent-Token", &target.agent_token)
                .send()
                .await
            {
                Ok(resp) if resp.status().is_success() => resp.json::<NodeGatewayStatus>().await.ok(),
                _ => None,
            }
        }));
    }

    let mut ingresses = Vec::new();
    let mut certs = Vec::new();
    let mut security = Vec::new();

    for h in handles {
        if let Ok(Some(mut st)) = h.await {
            ingresses.append(&mut st.ingresses);
            certs.append(&mut st.certs);
            security.push(st.security);
        }
    }

    Json(ClusterGatewayResponse {
        generated_at: now_secs(),
        ingresses,
        certs,
        security,
    })
}

async fn forward_node_gateway_action(
    state: &ServerState,
    node: String,
    agent_path: &str,
    reason: &str,
) -> Result<Json<GatewayActionResponse>, (StatusCode, String)> {
    let target = state
        .cfg
        .nodes
        .iter()
        .find(|n| n.name == node)
        .cloned()
        .ok_or_else(|| (StatusCode::NOT_FOUND, format!("unknown node: {node}")))?;

    let base = target.agent_url.trim_end_matches('/');
    let resp = state
        .http
        .post(format!("{base}{agent_path}"))
        .header("X-Agent-Token", &target.agent_token)
        .send()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("agent unreachable: {e}")))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
            text,
        ));
    }

    let body = resp
        .json::<GatewayActionResponse>()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("invalid agent response: {e}")))?;

    let ts = now_secs();
    push_server_event(
        &state.server_events,
        ClusterEvent {
            id: format!("srv-{reason}-{node}-{ts}"),
            timestamp: ts,
            node,
            namespace: "web".to_string(),
            involved_object: body.action.clone(),
            event_type: "Normal".to_string(),
            reason: reason.to_string(),
            message: body.message.clone(),
        },
    )
    .await;

    Ok(Json(body))
}

async fn handle_node_cert_renew(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path(node): Path<String>,
) -> Result<Json<GatewayActionResponse>, (StatusCode, String)> {
    forward_node_gateway_action(&state, node, "/agent/cert/renew", "CertRenewed").await
}

async fn handle_node_security_harden(
    _user: AuthUser,
    State(state): State<ServerState>,
    Path(node): Path<String>,
) -> Result<Json<GatewayActionResponse>, (StatusCode, String)> {
    forward_node_gateway_action(&state, node, "/agent/security/harden", "SecurityHardened").await
}
