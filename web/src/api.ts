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

export interface LogsResponse {
  node: string;
  name: string;
  unit: string;
  lines: number;
  logs: string;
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
