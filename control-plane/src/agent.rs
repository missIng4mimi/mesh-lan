use crate::model::{
    AgentConfig, ClusterEvent, LogsResponse, MeshNodeStatus, NodeInfo, PodActionResponse, PodInfo,
    ProbeSpec, ServiceSpec, WorkloadActionResponse,
};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, get, post},
    Json, Router,
};
use serde::Deserialize;
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::net::TcpStream;
use tokio::process::Command;
use tokio::sync::RwLock;

const MAX_AGENT_EVENTS: usize = 200;

#[derive(Debug, Clone)]
struct PodRuntimeState {
    probe_status: String,
    probe_message: Option<String>,
    consecutive_failures: u32,
    restart_count: u32,
}

impl Default for PodRuntimeState {
    fn default() -> Self {
        Self {
            probe_status: "None".to_string(),
            probe_message: None,
            consecutive_failures: 0,
            restart_count: 0,
        }
    }
}

#[derive(Clone)]
struct AgentState {
    cfg: Arc<AgentConfig>,
    services: Arc<RwLock<Vec<ServiceSpec>>>,
    runtime: Arc<RwLock<HashMap<String, PodRuntimeState>>>,
    events: Arc<RwLock<VecDeque<ClusterEvent>>>,
    http: reqwest::Client,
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

async fn push_event(events: &RwLock<VecDeque<ClusterEvent>>, ev: ClusterEvent) {
    let mut guard = events.write().await;
    guard.push_front(ev);
    while guard.len() > MAX_AGENT_EVENTS {
        guard.pop_back();
    }
}

fn make_event(
    node: &str,
    namespace: &str,
    involved_object: &str,
    event_type: &str,
    reason: &str,
    message: String,
) -> ClusterEvent {
    let ts = now_secs();
    ClusterEvent {
        id: format!("{node}-{involved_object}-{reason}-{ts}"),
        timestamp: ts,
        node: node.to_string(),
        namespace: namespace.to_string(),
        involved_object: involved_object.to_string(),
        event_type: event_type.to_string(),
        reason: reason.to_string(),
        message,
    }
}

fn check_agent_auth(headers: &HeaderMap, expected: &str) -> Result<(), (StatusCode, String)> {
    let got = headers
        .get("X-Agent-Token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if got != expected {
        return Err((StatusCode::UNAUTHORIZED, "invalid agent token".to_string()));
    }
    Ok(())
}

pub async fn run_agent(cfg: AgentConfig) -> Result<(), Box<dyn std::error::Error>> {
    let bind_addr = cfg.bind_addr.clone();
    let initial_services = cfg.services.clone();
    let state = AgentState {
        cfg: Arc::new(cfg),
        services: Arc::new(RwLock::new(initial_services)),
        runtime: Arc::new(RwLock::new(HashMap::new())),
        events: Arc::new(RwLock::new(VecDeque::with_capacity(MAX_AGENT_EVENTS))),
        http: reqwest::Client::builder()
            .timeout(Duration::from_secs(3))
            .build()?,
    };

    // Background probe & auto-heal loop
    let probe_state = state.clone();
    tokio::spawn(async move {
        run_probe_loop(probe_state).await;
    });

    let app = Router::new()
        .route("/agent/info", get(handle_info))
        .route("/agent/pods", get(handle_pods))
        .route("/agent/pods/:name/:action", post(handle_pod_action))
        .route("/agent/pods/:name/logs", get(handle_pod_logs))
        .route("/agent/workloads", post(handle_upsert_workload))
        .route("/agent/workloads/:name", delete(handle_delete_workload))
        .route("/agent/events", get(handle_events))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    println!("mesh-control-plane agent listening on {bind_addr}");
    axum::serve(listener, app).await?;
    Ok(())
}

async fn run_probe_loop(state: AgentState) {
    let mut ticker = tokio::time::interval(Duration::from_secs(15));
    loop {
        ticker.tick().await;
        let services = state.services.read().await.clone();
        for svc in services {
            let Some(probe) = &svc.probe else {
                continue;
            };
            let ok_res = execute_probe(&state.http, probe).await;
            let mut should_restart = false;
            let mut fail_msg = String::new();

            {
                let mut rt_guard = state.runtime.write().await;
                let entry = rt_guard.entry(svc.name.clone()).or_default();
                match ok_res {
                    Ok(msg) => {
                        let was_unhealthy = entry.probe_status == "Unhealthy";
                        entry.probe_status = "Healthy".to_string();
                        entry.probe_message = Some(msg);
                        entry.consecutive_failures = 0;
                        if was_unhealthy {
                            push_event(
                                &state.events,
                                make_event(
                                    &state.cfg.node_name,
                                    &svc.namespace,
                                    &svc.name,
                                    "Normal",
                                    "ProbeRecovered",
                                    format!("Health probe recovered for {}", svc.unit),
                                ),
                            )
                            .await;
                        }
                    }
                    Err(err) => {
                        entry.probe_status = "Unhealthy".to_string();
                        entry.probe_message = Some(err.clone());
                        entry.consecutive_failures = entry.consecutive_failures.saturating_add(1);
                        fail_msg = err;
                        if entry.consecutive_failures >= 3 && svc.restart_policy != "Never" {
                            should_restart = true;
                            entry.consecutive_failures = 0;
                            entry.restart_count = entry.restart_count.saturating_add(1);
                        }
                    }
                }
            }

            if should_restart {
                let restart_ok = if cfg!(target_os = "linux") {
                    Command::new("systemctl")
                        .args(["restart", &svc.unit])
                        .output()
                        .await
                        .map(|o| o.status.success())
                        .unwrap_or(false)
                } else {
                    true
                };

                push_event(
                    &state.events,
                    make_event(
                        &state.cfg.node_name,
                        &svc.namespace,
                        &svc.name,
                        "Warning",
                        "AutoRestart",
                        format!(
                            "Probe failed 3 times ({fail_msg}); auto-restart {} => {}",
                            svc.unit,
                            if restart_ok { "ok" } else { "failed" }
                        ),
                    ),
                )
                .await;
            }
        }
    }
}

async fn execute_probe(http: &reqwest::Client, probe: &ProbeSpec) -> Result<String, String> {
    let timeout = Duration::from_millis(probe.timeout_ms.clamp(200, 10_000));
    match probe.kind.to_lowercase().as_str() {
        "http" => {
            let resp = tokio::time::timeout(timeout, http.get(&probe.target).send())
                .await
                .map_err(|_| "http probe timeout".to_string())?
                .map_err(|e| format!("http error: {e}"))?;
            if resp.status().is_success() {
                Ok(format!("HTTP {}", resp.status().as_u16()))
            } else {
                Err(format!("HTTP {}", resp.status().as_u16()))
            }
        }
        "tcp" => {
            tokio::time::timeout(timeout, TcpStream::connect(&probe.target))
                .await
                .map_err(|_| "tcp probe timeout".to_string())?
                .map_err(|e| format!("tcp error: {e}"))?;
            Ok("TCP connected".to_string())
        }
        other => Err(format!("unsupported probe kind: {other}")),
    }
}

async fn handle_info(
    State(state): State<AgentState>,
    headers: HeaderMap,
) -> Result<Json<NodeInfo>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;

    let (hostname, uptime_sec, load_1m, mem_total_mb, mem_used_mb) = collect_host_metrics().await;

    let mut mesh = None;
    if let Some(url) = &state.cfg.mesh_status_url {
        if let Ok(resp) = state.http.get(url).send().await {
            if resp.status().is_success() {
                mesh = resp.json::<MeshNodeStatus>().await.ok();
            }
        }
    }

    Ok(Json(NodeInfo {
        name: state.cfg.node_name.clone(),
        role: state.cfg.role.clone(),
        vip: state.cfg.vip.clone(),
        online: true,
        hostname,
        uptime_sec,
        load_1m,
        mem_total_mb,
        mem_used_mb,
        mesh,
        error: None,
    }))
}

async fn handle_pods(
    State(state): State<AgentState>,
    headers: HeaderMap,
) -> Result<Json<Vec<PodInfo>>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;

    let services = state.services.read().await.clone();
    let rt_map = state.runtime.read().await.clone();
    let mut pods = Vec::with_capacity(services.len());
    for svc in &services {
        let rt = rt_map.get(&svc.name).cloned().unwrap_or_default();
        pods.push(inspect_service(&state.cfg.node_name, svc, &rt).await);
    }
    Ok(Json(pods))
}

async fn handle_upsert_workload(
    State(state): State<AgentState>,
    headers: HeaderMap,
    Json(spec): Json<ServiceSpec>,
) -> Result<Json<WorkloadActionResponse>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;
    if spec.name.trim().is_empty() || spec.unit.trim().is_empty() {
        return Err((StatusCode::BAD_REQUEST, "name and unit are required".to_string()));
    }

    let name = spec.name.clone();
    let ns = spec.namespace.clone();
    let unit = spec.unit.clone();
    {
        let mut guard = state.services.write().await;
        if let Some(existing) = guard.iter_mut().find(|s| s.name == name) {
            *existing = spec;
        } else {
            guard.push(spec);
        }
    }

    push_event(
        &state.events,
        make_event(
            &state.cfg.node_name,
            &ns,
            &name,
            "Normal",
            "WorkloadRegistered",
            format!("Registered workload {name} ({unit})"),
        ),
    )
    .await;

    Ok(Json(WorkloadActionResponse {
        ok: true,
        node: state.cfg.node_name.clone(),
        name,
        message: format!("workload {unit} registered"),
    }))
}

async fn handle_delete_workload(
    State(state): State<AgentState>,
    headers: HeaderMap,
    Path(name): Path<String>,
) -> Result<Json<WorkloadActionResponse>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;

    let removed_ns = {
        let mut guard = state.services.write().await;
        let idx = guard
            .iter()
            .position(|s| s.name == name)
            .ok_or_else(|| (StatusCode::NOT_FOUND, format!("pod {name} not configured")))?;
        let removed = guard.remove(idx);
        removed.namespace
    };
    state.runtime.write().await.remove(&name);

    push_event(
        &state.events,
        make_event(
            &state.cfg.node_name,
            &removed_ns,
            &name,
            "Normal",
            "WorkloadRemoved",
            format!("Removed workload {name} from agent"),
        ),
    )
    .await;

    Ok(Json(WorkloadActionResponse {
        ok: true,
        node: state.cfg.node_name.clone(),
        name,
        message: "workload removed".to_string(),
    }))
}

async fn handle_events(
    State(state): State<AgentState>,
    headers: HeaderMap,
) -> Result<Json<Vec<ClusterEvent>>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;
    let list: Vec<ClusterEvent> = state.events.read().await.iter().cloned().collect();
    Ok(Json(list))
}

async fn handle_pod_action(
    State(state): State<AgentState>,
    headers: HeaderMap,
    Path((name, action)): Path<(String, String)>,
) -> Result<Json<PodActionResponse>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;

    if !matches!(action.as_str(), "start" | "stop" | "restart") {
        return Err((StatusCode::BAD_REQUEST, "unsupported action".to_string()));
    }

    let svc = {
        let guard = state.services.read().await;
        guard
            .iter()
            .find(|s| s.name == name)
            .cloned()
            .ok_or_else(|| (StatusCode::NOT_FOUND, format!("pod {name} not configured")))?
    };

    if action == "restart" {
        let mut rt = state.runtime.write().await;
        let entry = rt.entry(name.clone()).or_default();
        entry.restart_count = entry.restart_count.saturating_add(1);
    }

    if !cfg!(target_os = "linux") {
        return Ok(Json(PodActionResponse {
            ok: true,
            node: state.cfg.node_name.clone(),
            name,
            action: action.clone(),
            message: format!("mock {action} executed for {}", svc.unit),
        }));
    }

    let out = Command::new("systemctl")
        .arg(&action)
        .arg(&svc.unit)
        .output()
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("exec systemctl: {e}")))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("systemctl {action} {} failed: {stderr}", svc.unit),
        ));
    }

    Ok(Json(PodActionResponse {
        ok: true,
        node: state.cfg.node_name.clone(),
        name,
        action: action.clone(),
        message: format!("systemctl {action} {} succeeded", svc.unit),
    }))
}

async fn handle_pod_logs(
    State(state): State<AgentState>,
    headers: HeaderMap,
    Path(name): Path<String>,
    Query(query): Query<LogsQuery>,
) -> Result<Json<LogsResponse>, (StatusCode, String)> {
    check_agent_auth(&headers, &state.cfg.agent_token)?;

    let svc = {
        let guard = state.services.read().await;
        guard
            .iter()
            .find(|s| s.name == name)
            .cloned()
            .ok_or_else(|| (StatusCode::NOT_FOUND, format!("pod {name} not configured")))?
    };

    let lines = query.lines.unwrap_or(100).clamp(10, 500);

    if !cfg!(target_os = "linux") {
        return Ok(Json(LogsResponse {
            node: state.cfg.node_name.clone(),
            name,
            unit: svc.unit.clone(),
            lines,
            logs: format!(
                "[mock] {} is running on non-linux dev host (requested last {lines} lines)",
                svc.unit
            ),
        }));
    }

    let out = Command::new("journalctl")
        .args(["-u", &svc.unit, "-n", &lines.to_string(), "--no-pager"])
        .output()
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("exec journalctl: {e}")))?;

    let logs = if out.status.success() {
        String::from_utf8_lossy(&out.stdout).to_string()
    } else {
        String::from_utf8_lossy(&out.stderr).to_string()
    };

    Ok(Json(LogsResponse {
        node: state.cfg.node_name.clone(),
        name,
        unit: svc.unit.clone(),
        lines,
        logs,
    }))
}

async fn collect_host_metrics() -> (String, u64, f64, u64, u64) {
    if !cfg!(target_os = "linux") {
        return ("dev-host".to_string(), 3600, 0.25, 2048, 768);
    }

    let hostname = tokio::fs::read_to_string("/etc/hostname")
        .await
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|_| "unknown".to_string());

    let uptime_sec = tokio::fs::read_to_string("/proc/uptime")
        .await
        .ok()
        .and_then(|s| s.split_whitespace().next()?.parse::<f64>().ok())
        .map(|v| v as u64)
        .unwrap_or(0);

    let load_1m = tokio::fs::read_to_string("/proc/loadavg")
        .await
        .ok()
        .and_then(|s| s.split_whitespace().next()?.parse::<f64>().ok())
        .unwrap_or(0.0);

    let mut mem_total_kb = 0u64;
    let mut mem_avail_kb = 0u64;
    if let Ok(meminfo) = tokio::fs::read_to_string("/proc/meminfo").await {
        for line in meminfo.lines() {
            if let Some(rest) = line.strip_prefix("MemTotal:") {
                mem_total_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(0);
            } else if let Some(rest) = line.strip_prefix("MemAvailable:") {
                mem_avail_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(0);
            }
        }
    }
    let mem_total_mb = mem_total_kb / 1024;
    let mem_used_mb = mem_total_kb.saturating_sub(mem_avail_kb) / 1024;

    (hostname, uptime_sec, load_1m, mem_total_mb, mem_used_mb)
}

async fn inspect_service(
    node_name: &str,
    svc: &ServiceSpec,
    rt: &PodRuntimeState,
) -> PodInfo {
    if !cfg!(target_os = "linux") {
        return PodInfo {
            name: svc.name.clone(),
            unit: svc.unit.clone(),
            node: node_name.to_string(),
            namespace: svc.namespace.clone(),
            kind: svc.kind.clone(),
            status: "Running".to_string(),
            active_state: "active".to_string(),
            sub_state: "running".to_string(),
            memory_mb: 18.5,
            pid: 1234,
            labels: svc.labels.clone(),
            probe_status: if svc.probe.is_some() {
                rt.probe_status.clone()
            } else {
                "None".to_string()
            },
            probe_message: rt.probe_message.clone(),
            restart_count: rt.restart_count,
            restart_policy: svc.restart_policy.clone(),
        };
    }

    let out = Command::new("systemctl")
        .args([
            "show",
            &svc.unit,
            "--property=ActiveState,SubState,MainPID,MemoryCurrent",
        ])
        .output()
        .await;

    let mut active_state = "unknown".to_string();
    let mut sub_state = "unknown".to_string();
    let mut pid = 0u32;
    let mut memory_mb = 0.0f64;

    if let Ok(output) = out {
        let text = String::from_utf8_lossy(&output.stdout);
        for line in text.lines() {
            if let Some((k, v)) = line.split_once('=') {
                match k {
                    "ActiveState" => active_state = v.trim().to_string(),
                    "SubState" => sub_state = v.trim().to_string(),
                    "MainPID" => pid = v.trim().parse::<u32>().unwrap_or(0),
                    "MemoryCurrent" => {
                        if let Ok(bytes) = v.trim().parse::<u64>() {
                            if bytes < u64::MAX / 2 {
                                memory_mb = (bytes as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0;
                            }
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    let status = match active_state.as_str() {
        "active" => "Running",
        "activating" | "reloading" => "Pending",
        "failed" => "CrashLoopBackOff",
        "inactive" | "deactivating" => "Stopped",
        _ => "Unknown",
    }
    .to_string();

    PodInfo {
        name: svc.name.clone(),
        unit: svc.unit.clone(),
        node: node_name.to_string(),
        namespace: svc.namespace.clone(),
        kind: svc.kind.clone(),
        status,
        active_state,
        sub_state,
        memory_mb,
        pid,
        labels: svc.labels.clone(),
        probe_status: if svc.probe.is_some() {
            rt.probe_status.clone()
        } else {
            "None".to_string()
        },
        probe_message: rt.probe_message.clone(),
        restart_count: rt.restart_count,
        restart_policy: svc.restart_policy.clone(),
    }
}
