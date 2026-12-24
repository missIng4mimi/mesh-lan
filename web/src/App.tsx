import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Box,
  Cpu,
  LogOut,
  Network,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Server,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import {
  clearAuth,
  ClusterOverview,
  getOverview,
  getPodLogs,
  getSavedToken,
  getSavedUser,
  login,
  podAction,
  PodInfo,
} from './api';

function formatUptime(sec: number): string {
  if (!sec) return '-';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function roleBadgeClass(role: string): string {
  switch (role) {
    case 'master':
      return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
    case 'compute':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
    case 'proxy':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    default:
      return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
  }
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Running':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'Pending':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'CrashLoopBackOff':
      return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
    case 'Stopped':
      return 'bg-slate-700/40 text-slate-400 border-slate-600/40';
    default:
      return 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  }
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => getSavedToken());
  const [username, setUsername] = useState<string>(() => getSavedUser() || 'admin');

  // 登录表单状态
  const [accessKey, setAccessKey] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // 集群数据状态
  const [overview, setOverview] = useState<ClusterOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // 过滤状态
  const [nodeFilter, setNodeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchText, setSearchText] = useState('');

  // 操作与日志抽屉
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [logTarget, setLogTarget] = useState<PodInfo | null>(null);
  const [logText, setLogText] = useState('');
  const [logLoading, setLogLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await getOverview();
      setOverview(data);
      setErrorMsg(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'UNAUTHORIZED') {
        setToken(null);
        setOverview(null);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadData();
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadData();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [token, autoRefresh, loadData]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginErr(null);
    try {
      const res = await login(accessKey.trim());
      setToken(res.token);
      setUsername(res.username);
      setAccessKey('');
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    setToken(null);
    setOverview(null);
  };

  const handlePodAction = async (pod: PodInfo, action: 'start' | 'stop' | 'restart') => {
    if (action === 'stop' && !window.confirm(`确认停止 ${pod.node} 上的 ${pod.name} (${pod.unit}) 吗？`)) {
      return;
    }
    const key = `${pod.node}/${pod.name}`;
    setActionBusyKey(key);
    try {
      const res = await podAction(pod.node, pod.name, action);
      setToast(`${res.node} / ${res.name}: ${res.action} 成功`);
      await loadData();
    } catch (err) {
      setToast(`操作失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setActionBusyKey(null);
    }
  };

  const openLogs = async (pod: PodInfo) => {
    setLogTarget(pod);
    setLogLoading(true);
    setLogText('正在加载日志...');
    try {
      const res = await getPodLogs(pod.node, pod.name, 150);
      setLogText(res.logs || '(暂无日志输出)');
    } catch (err) {
      setLogText(`加载日志失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLogLoading(false);
    }
  };

  const stats = useMemo(() => {
    const nodes = overview?.nodes ?? [];
    const pods = overview?.pods ?? [];
    const onlineNodes = nodes.filter((n) => n.online).length;
    const runningPods = pods.filter((p) => p.status === 'Running').length;
    const abnormalPods = pods.filter((p) => p.status === 'CrashLoopBackOff' || p.status === 'Unknown').length;
    const totalMemMb = nodes.reduce((acc, n) => acc + (n.mem_total_mb || 0), 0);
    const usedMemMb = nodes.reduce((acc, n) => acc + (n.mem_used_mb || 0), 0);
    return {
      onlineNodes,
      totalNodes: nodes.length,
      runningPods,
      totalPods: pods.length,
      abnormalPods,
      totalMemMb,
      usedMemMb,
    };
  }, [overview]);

  const filteredPods = useMemo(() => {
    const pods = overview?.pods ?? [];
    const kw = searchText.trim().toLowerCase();
    return pods.filter((p) => {
      if (nodeFilter !== 'all' && p.node !== nodeFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (kw) {
        const hit =
          p.name.toLowerCase().includes(kw) ||
          p.unit.toLowerCase().includes(kw) ||
          p.namespace.toLowerCase().includes(kw) ||
          p.kind.toLowerCase().includes(kw);
        if (!hit) return false;
      }
      return true;
    });
  }, [overview, nodeFilter, statusFilter, searchText]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Network className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-100">mesh-lan 集群控制台</h1>
              <p className="text-xs text-slate-400">内网通信 · Pod 服务统一管控</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">访问密钥 (Access Key)</label>
              <input
                type="password"
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                required
                placeholder="请输入访问密钥"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {loginErr && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {loginErr}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              {loginLoading ? '登录中...' : '登录控制台'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight">mesh-lan Console</h1>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
                  10.99.0.0/24
                </span>
              </div>
              <p className="text-xs text-slate-400">登录用户: {username}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <label className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 text-indigo-500"
              />
              5s 自动刷新
            </label>
            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-300 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              退出
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            获取集群状态失败: {errorMsg}
          </div>
        )}

        {/* 概览指标卡片 */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>在线节点 (Nodes)</span>
              <Server className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.onlineNodes} <span className="text-sm font-normal text-slate-500">/ {stats.totalNodes}</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>运行中 Pods</span>
              <Box className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.runningPods} <span className="text-sm font-normal text-slate-500">/ {stats.totalPods}</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>集群内存占用</span>
              <Cpu className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold">
              {(stats.usedMemMb / 1024).toFixed(1)}
              <span className="text-sm font-normal text-slate-500"> / {(stats.totalMemMb / 1024).toFixed(1)} GiB</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>异常服务</span>
              <Activity className={`h-4 w-4 ${stats.abnormalPods > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
            </div>
            <div className={`mt-2 text-2xl font-semibold ${stats.abnormalPods > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {stats.abnormalPods}
            </div>
          </div>
        </section>

        {/* Nodes 节点视图 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Server className="h-4 w-4 text-indigo-400" />
              节点状态 (Nodes)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {(overview?.nodes ?? []).map((node) => {
              const memPct =
                node.mem_total_mb > 0 ? Math.min(100, Math.round((node.mem_used_mb / node.mem_total_mb) * 100)) : 0;
              return (
                <div
                  key={node.name}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${node.online ? 'bg-emerald-400' : 'bg-rose-500'}`}
                        />
                        <span className="font-medium text-sm text-slate-100">{node.name}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400 font-mono">{node.vip}</p>
                    </div>
                    <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${roleBadgeClass(node.role)}`}>
                      {node.role}
                    </span>
                  </div>

                  {node.online ? (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-400">
                          <span>内存</span>
                          <span>
                            {node.mem_used_mb} / {node.mem_total_mb} MB ({memPct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${memPct > 85 ? 'bg-rose-500' : 'bg-indigo-500'}`}
                            style={{ width: `${memPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                        <span>Load: {node.load_1m.toFixed(2)}</span>
                        <span>Up: {formatUptime(node.uptime_sec)}</span>
                      </div>

                      {node.mesh && node.mesh.peers.length > 0 && (
                        <div className="pt-1 border-t border-slate-800/80 space-y-1">
                          <div className="text-[11px] text-slate-500">Mesh Peers RTT</div>
                          <div className="flex flex-wrap gap-1.5">
                            {node.mesh.peers.map((peer) => (
                              <span
                                key={peer.vip}
                                className="rounded bg-slate-950 px-1.5 py-0.5 text-[11px] font-mono text-slate-300 border border-slate-800"
                              >
                                {peer.vip.replace('10.99.0.', '.')} {peer.rtt_ms > 0 ? `${peer.rtt_ms.toFixed(1)}ms` : '-'}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-2.5 text-xs text-rose-300 break-all">
                      节点离线: {node.error || '无法连接 Agent'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Pods 统一管控表格 */}
        <section className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Box className="h-4 w-4 text-emerald-400" />
              工作负载与服务 (Pods)
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="搜索名称 / unit / ns..."
                  className="rounded-lg border border-slate-800 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <select
                value={nodeFilter}
                onChange={(e) => setNodeFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">全部节点</option>
                {(overview?.nodes ?? []).map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">全部状态</option>
                <option value="Running">Running</option>
                <option value="Stopped">Stopped</option>
                <option value="CrashLoopBackOff">CrashLoopBackOff</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/90 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Pod 名称</th>
                  <th className="px-4 py-3 font-medium">Namespace</th>
                  <th className="px-4 py-3 font-medium">类型</th>
                  <th className="px-4 py-3 font-medium">所在节点</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 font-medium">内存</th>
                  <th className="px-4 py-3 font-medium">PID</th>
                  <th className="px-4 py-3 font-medium text-right">管控操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredPods.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      暂无匹配的 Pod 服务
                    </td>
                  </tr>
                ) : (
                  filteredPods.map((pod) => {
                    const busy = actionBusyKey === `${pod.node}/${pod.name}`;
                    return (
                      <tr key={`${pod.node}/${pod.name}`} className="hover:bg-slate-800/30 transition">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">{pod.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{pod.unit}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{pod.namespace}</td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                            {pod.kind}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300">{pod.node}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(pod.status)}`}
                          >
                            {pod.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300">
                          {pod.memory_mb > 0 ? `${pod.memory_mb.toFixed(1)} MB` : '-'}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400">{pod.pid || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {pod.status !== 'Running' && (
                              <button
                                disabled={busy}
                                onClick={() => void handlePodAction(pod, 'start')}
                                title="启动"
                                className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                              >
                                <Play className="h-3 w-3" /> 启动
                              </button>
                            )}
                            <button
                              disabled={busy}
                              onClick={() => void handlePodAction(pod, 'restart')}
                              title="重启"
                              className="inline-flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                            >
                              <RotateCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} /> 重启
                            </button>
                            {pod.status === 'Running' && (
                              <button
                                disabled={busy}
                                onClick={() => void handlePodAction(pod, 'stop')}
                                title="停止"
                                className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                              >
                                <Square className="h-3 w-3" /> 停止
                              </button>
                            )}
                            <button
                              onClick={() => void openLogs(pod)}
                              title="查看日志"
                              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                            >
                              <Terminal className="h-3 w-3" /> Logs
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Toast 提示 */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-40 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs text-slate-100 shadow-xl">
          {toast}
        </div>
      )}

      {/* 右侧日志抽屉 */}
      {logTarget && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  {logTarget.node} / {logTarget.name}
                </h3>
                <p className="text-xs font-mono text-slate-400">{logTarget.unit}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void openLogs(logTarget)}
                  disabled={logLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  <RefreshCw className={`h-3 w-3 ${logLoading ? 'animate-spin' : ''}`} /> 刷新日志
                </button>
                <button
                  onClick={() => setLogTarget(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-xs font-mono leading-relaxed text-slate-300 whitespace-pre-wrap break-all bg-slate-950">
              {logText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
