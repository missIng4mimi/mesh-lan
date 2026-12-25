export interface MeshPeerStatus {
  vip: string;
  endpoint: string;
  rtt_ms: number;
  rx_packets: number;
  tx_packets: number;
  last_seen?: string;
}

export interface MeshNodeStatus {
  role: string;
  local_cidr: string;
  peers: MeshPeerStatus[];
}

export interface NodeInfo {
  name: string;
  role: string;
  vip: string;
  online: boolean;
  hostname: string;
  uptime_sec: number;
  load_1m: number;
  mem_total_mb: number;
  mem_used_mb: number;
  mesh?: MeshNodeStatus | null;
  error?: string | null;
}

export interface ProbeSpec {
  kind: 'http' | 'tcp';
  target: string;
  interval_sec?: number;
  timeout_ms?: number;
}

export interface ServiceWorkloadSpec {
  name: string;
  unit: string;
  namespace: string;
  kind: string;
  labels?: Record<string, string>;
  probe?: ProbeSpec | null;
  restart_policy?: 'Always' | 'OnFailure' | 'Never';
}

export interface PodInfo {
  name: string;
  unit: string;
  node: string;
  namespace: string;
  kind: string;
  status: string;
  active_state: string;
  sub_state: string;
  memory_mb: number;
  pid: number;
  labels?: Record<string, string>;
  probe_status?: string;
  probe_message?: string | null;
  restart_count?: number;
  restart_policy?: string;
}

export interface ClusterOverview {
  generated_at: number;
  nodes: NodeInfo[];
  pods: PodInfo[];
}

export interface PodActionResponse {
  ok: boolean;
  node: string;
  name: string;
  action: string;
  message: string;
}

export interface WorkloadActionResponse {
  ok: boolean;
  node: string;
  name: string;
  message: string;
}

export interface LogsResponse {
  node: string;
  name: string;
  unit: string;
  lines: number;
  logs: string;
}

export interface ClusterEvent {
  id: string;
  timestamp: number;
  node: string;
  namespace: string;
  involved_object: string;
  event_type: 'Normal' | 'Warning' | string;
  reason: string;
  message: string;
}

export interface NamespaceSummary {
  name: string;
  total_pods: number;
  running_pods: number;
  unhealthy_pods: number;
}

export interface NodeMetricPoint {
  timestamp: number;
  load_1m: number;
  mem_used_mb: number;
  mem_total_mb: number;
  online: boolean;
}

export interface MetricsHistoryResponse {
  nodes: Record<string, NodeMetricPoint[]>;
}

const TOKEN_KEY = 'mesh_lan_token';
const USER_KEY = 'mesh_lan_user';

export function getSavedToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getSavedUser(): string | null {
  return localStorage.getItem(USER_KEY);
}

export function saveAuth(token: string, username: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, username);
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getSavedToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const resp = await fetch(path, { ...init, headers });
  if (resp.status === 401) {
    clearAuth();
    throw new Error('UNAUTHORIZED');
  }
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || `HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

export async function login(key: string): Promise<{ token: string; username: string }> {
  const res = await apiFetch<{ token: string; username: string }>('/api/login', {
    method: 'POST',
    body: JSON.stringify({ key }),
  });
  saveAuth(res.token, res.username);
  return res;
}

export function getOverview(): Promise<ClusterOverview> {
  return apiFetch<ClusterOverview>('/api/cluster/overview');
}

export function podAction(
  node: string,
  name: string,
  action: 'start' | 'stop' | 'restart'
): Promise<PodActionResponse> {
  return apiFetch<PodActionResponse>(
    `/api/pods/${encodeURIComponent(node)}/${encodeURIComponent(name)}/${action}`,
    { method: 'POST' }
  );
}

export function getPodLogs(node: string, name: string, lines = 120): Promise<LogsResponse> {
  return apiFetch<LogsResponse>(
    `/api/pods/${encodeURIComponent(node)}/${encodeURIComponent(name)}/logs?lines=${lines}`
  );
}

export function registerWorkload(
  node: string,
  spec: ServiceWorkloadSpec
): Promise<WorkloadActionResponse> {
  return apiFetch<WorkloadActionResponse>(
    `/api/v1/nodes/${encodeURIComponent(node)}/workloads`,
    {
      method: 'POST',
      body: JSON.stringify(spec),
    }
  );
}

export function deleteWorkload(node: string, name: string): Promise<WorkloadActionResponse> {
  return apiFetch<WorkloadActionResponse>(
    `/api/v1/nodes/${encodeURIComponent(node)}/workloads/${encodeURIComponent(name)}`,
    { method: 'DELETE' }
  );
}

export function getEvents(): Promise<ClusterEvent[]> {
  return apiFetch<ClusterEvent[]>('/api/v1/events');
}

export function getMetricsHistory(): Promise<MetricsHistoryResponse> {
  return apiFetch<MetricsHistoryResponse>('/api/v1/metrics/history');
}

export function getNamespaces(): Promise<NamespaceSummary[]> {
  return apiFetch<NamespaceSummary[]>('/api/v1/namespaces');
}

export interface IngressRoute {
  node: string;
  server_names: string[];
  listen_ports: string[];
  target: string;
  https: boolean;
  config_file: string;
}

export interface TlsCertInfo {
  node: string;
  path: string;
  san: string;
  issuer: string;
  not_after: string;
  days_left: number;
  auto_renew: boolean;
}

export interface SecurityPosture {
  node: string;
  tcp_syncookies: boolean;
  tcp_max_syn_backlog: number;
  rp_filter: number;
  firewall_active: boolean;
  nginx_rate_limit: boolean;
  hardened: boolean;
}

export interface ClusterGatewayResponse {
  generated_at: number;
  ingresses: IngressRoute[];
  certs: TlsCertInfo[];
  security: SecurityPosture[];
}

export interface GatewayActionResponse {
  ok: boolean;
  node: string;
  action: string;
  message: string;
}

export function getGateway(): Promise<ClusterGatewayResponse> {
  return apiFetch<ClusterGatewayResponse>('/api/cluster/gateway');
}

export function renewNodeCert(node: string): Promise<GatewayActionResponse> {
  return apiFetch<GatewayActionResponse>(`/api/nodes/${encodeURIComponent(node)}/cert/renew`, {
    method: 'POST',
  });
}

export function hardenNodeSecurity(node: string): Promise<GatewayActionResponse> {
  return apiFetch<GatewayActionResponse>(
    `/api/nodes/${encodeURIComponent(node)}/security/harden`,
    { method: 'POST' }
  );
}
