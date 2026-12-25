use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProbeSpec {
    /// "http" or "tcp"
    pub kind: String,
    /// e.g. "http://127.0.0.1:8080/health" or "127.0.0.1:5432"
    pub target: String,
    #[serde(default = "default_probe_interval")]
    pub interval_sec: u64,
    #[serde(default = "default_probe_timeout")]
    pub timeout_ms: u64,
}

fn default_probe_interval() -> u64 {
    15
}

fn default_probe_timeout() -> u64 {
    2000
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceSpec {
    pub name: String,
    pub unit: String,
    #[serde(default = "default_namespace")]
    pub namespace: String,
    #[serde(default = "default_kind")]
    pub kind: String,
    #[serde(default)]
    pub labels: HashMap<String, String>,
    #[serde(default)]
    pub probe: Option<ProbeSpec>,
    #[serde(default = "default_restart_policy")]
    pub restart_policy: String,
}

fn default_namespace() -> String {
    "default".to_string()
}

fn default_kind() -> String {
    "backend".to_string()
}

fn default_restart_policy() -> String {
    "Always".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct AgentConfig {
    pub node_name: String,
    #[serde(default = "default_role")]
    pub role: String,
    pub vip: String,
    pub bind_addr: String,
    pub agent_token: String,
    #[serde(default)]
    pub mesh_status_url: Option<String>,
    #[serde(default)]
    pub services: Vec<ServiceSpec>,
}

fn default_role() -> String {
    "node".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct NodeTarget {
    pub name: String,
    pub role: String,
    pub vip: String,
    pub agent_url: String,
    pub agent_token: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ServerConfig {
    pub bind_addr: String,
    #[serde(default = "default_web_dir")]
    pub web_dir: String,
    pub access_key: String,
    pub auth_secret: String,
    #[serde(default)]
    pub nodes: Vec<NodeTarget>,
}

fn default_web_dir() -> String {
    "../web/dist".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshPeerStatus {
    pub vip: String,
    pub endpoint: String,
    pub rtt_ms: f64,
    pub rx_packets: u64,
    pub tx_packets: u64,
    #[serde(default)]
    pub last_seen: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshNodeStatus {
    pub role: String,
    pub local_cidr: String,
    pub peers: Vec<MeshPeerStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NodeInfo {
    pub name: String,
    pub role: String,
    pub vip: String,
    pub online: bool,
    pub hostname: String,
    pub uptime_sec: u64,
    pub load_1m: f64,
    pub mem_total_mb: u64,
    pub mem_used_mb: u64,
    #[serde(default)]
    pub mesh: Option<MeshNodeStatus>,
    #[serde(default)]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PodInfo {
    pub name: String,
    pub unit: String,
    pub node: String,
    pub namespace: String,
    pub kind: String,
    pub status: String,
    pub active_state: String,
    pub sub_state: String,
    pub memory_mb: f64,
    pub pid: u32,
    #[serde(default)]
    pub labels: HashMap<String, String>,
    #[serde(default = "default_probe_status")]
    pub probe_status: String,
    #[serde(default)]
    pub probe_message: Option<String>,
    #[serde(default)]
    pub restart_count: u32,
    #[serde(default = "default_restart_policy")]
    pub restart_policy: String,
}

fn default_probe_status() -> String {
    "None".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClusterOverview {
    pub generated_at: u64,
    pub nodes: Vec<NodeInfo>,
    pub pods: Vec<PodInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PodActionResponse {
    pub ok: bool,
    pub node: String,
    pub name: String,
    pub action: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogsResponse {
    pub node: String,
    pub name: String,
    pub unit: String,
    pub lines: usize,
    pub logs: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClusterEvent {
    pub id: String,
    pub timestamp: u64,
    pub node: String,
    pub namespace: String,
    pub involved_object: String,
    /// "Normal" | "Warning"
    pub event_type: String,
    pub reason: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NamespaceSummary {
    pub name: String,
    pub total_pods: usize,
    pub running_pods: usize,
    pub unhealthy_pods: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NodeMetricPoint {
    pub timestamp: u64,
    pub load_1m: f64,
    pub mem_used_mb: u64,
    pub mem_total_mb: u64,
    pub online: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricsHistoryResponse {
    pub nodes: HashMap<String, Vec<NodeMetricPoint>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkloadActionResponse {
    pub ok: bool,
    pub node: String,
    pub name: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IngressRoute {
    pub node: String,
    pub server_names: Vec<String>,
    pub listen_ports: Vec<String>,
    pub target: String,
    pub https: bool,
    pub config_file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TlsCertInfo {
    pub node: String,
    pub path: String,
    pub san: String,
    pub issuer: String,
    pub not_after: String,
    pub days_left: i64,
    pub auto_renew: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityPosture {
    pub node: String,
    pub tcp_syncookies: bool,
    pub tcp_max_syn_backlog: u64,
    pub rp_filter: u32,
    pub firewall_active: bool,
    pub nginx_rate_limit: bool,
    pub hardened: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NodeGatewayStatus {
    pub node: String,
    pub ingresses: Vec<IngressRoute>,
    pub certs: Vec<TlsCertInfo>,
    pub security: SecurityPosture,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClusterGatewayResponse {
    pub generated_at: u64,
    pub ingresses: Vec<IngressRoute>,
    pub certs: Vec<TlsCertInfo>,
    pub security: Vec<SecurityPosture>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GatewayActionResponse {
    pub ok: bool,
    pub node: String,
    pub action: String,
    pub message: String,
}
