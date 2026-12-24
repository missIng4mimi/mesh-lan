use crate::model::{
    AgentConfig, LogsResponse, MeshNodeStatus, NodeInfo, PodActionResponse, PodInfo, ServiceSpec,
};
use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use std::sync::Arc;
use tokio::process::Command;

#[derive(Clone)]
struct AgentState {
    cfg: Arc<AgentConfig>,
    http: reqwest::Client,
}

#[derive(Deserialize)]
struct LogsQuery {
    lines: Option<usize>,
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
    let state = AgentState {
        cfg: Arc::new(cfg),
        http: reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()?,
    };

    let app = Router::new()
        .route("/agent/info", get(handle_info))
        .route("/agent/pods", get(handle_pods))
        .route("/agent/pods/:name/:action", post(handle_pod_action))
        .route("/agent/pods/:name/logs", get(handle_pod_logs))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    println!("mesh-control-plane agent listening on {bind_addr}");
    axum::serve(listener, app).await?;
    Ok(())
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

    let mut pods = Vec::with_capacity(state.cfg.services.len());
    for svc in &state.cfg.services {
        pods.push(inspect_service(&state.cfg.node_name, svc).await);
    }
    Ok(Json(pods))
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

    let svc = state
        .cfg
        .services
        .iter()
        .find(|s| s.name == name)
        .ok_or_else(|| (StatusCode::NOT_FOUND, format!("pod {name} not configured")))?;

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

    let svc = state
        .cfg
        .services
        .iter()
        .find(|s| s.name == name)
        .ok_or_else(|| (StatusCode::NOT_FOUND, format!("pod {name} not configured")))?;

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

async fn inspect_service(node_name: &str, svc: &ServiceSpec) -> PodInfo {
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
    }
}
