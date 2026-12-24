use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize)]
pub struct ServiceSpec {
    pub name: String,
    pub unit: String,
    #[serde(default = "default_namespace")]
    pub namespace: String,
    #[serde(default = "default_kind")]
    pub kind: String,
}

fn default_namespace() -> String {
    "default".to_string()
}

fn default_kind() -> String {
    "backend".to_string()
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
