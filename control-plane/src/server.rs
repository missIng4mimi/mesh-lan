use crate::auth::{sign_token, verify_token};
use crate::model::{
    ClusterOverview, LogsResponse, NodeInfo, NodeTarget, PodActionResponse, PodInfo, ServerConfig,
};
use axum::{
    async_trait,
    extract::{FromRequestParts, Path, Query, State},
    http::{request::Parts, HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tower_http::cors::CorsLayer;
use tower_http::services::{ServeDir, ServeFile};

#[derive(Clone)]
struct ServerState {
    cfg: Arc<ServerConfig>,
    http: reqwest::Client,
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

pub async fn run_server(cfg: ServerConfig) -> Result<(), Box<dyn std::error::Error>> {
    let bind_addr = cfg.bind_addr.clone();
    let web_dir = cfg.web_dir.clone();

    let state = ServerState {
        cfg: Arc::new(cfg),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(4))
            .build()?,
    };

    let spa_service =
        ServeDir::new(&web_dir).fallback(ServeFile::new(format!("{web_dir}/index.html")));

    let app = Router::new()
        .route("/api/health", get(handle_health))
        .route("/api/login", post(handle_login))
        .route("/api/me", get(handle_me))
        .route("/api/cluster/overview", get(handle_overview))
        .route("/api/pods/:node/:name/:action", post(handle_pod_action))
        .route("/api/pods/:node/:name/logs", get(handle_pod_logs))
        .fallback_service(spa_service)
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    println!("mesh-control-plane server listening on {bind_addr} (web_dir={web_dir})");
    axum::serve(listener, app).await?;
    Ok(())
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

    let generated_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    Json(ClusterOverview {
        generated_at,
        nodes,
        pods,
    })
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
    Ok(Json(body))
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
