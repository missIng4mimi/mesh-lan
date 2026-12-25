import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Box,
  CheckCircle2,
  RotateCw,
  Server,
  Share2,
  Terminal,
} from 'lucide-react';
import {
  clearAuth,
  ClusterEvent,
  ClusterGatewayResponse,
  ClusterOverview,
  deleteWorkload,
  getEvents,
  getGateway,
  getMetricsHistory,
  getOverview,
  getSavedToken,
  getSavedUser,
  hardenNodeSecurity,
  login,
  MetricsHistoryResponse,
  podAction,
  PodInfo,
  registerWorkload,
  renewNodeCert,
  ServiceWorkloadSpec,
} from './api';
import { ConfirmModal } from './components/ConfirmModal';
import { EventsView } from './components/EventsView';
import { GatewayView } from './components/GatewayView';
import { LogDrawer } from './components/LogDrawer';
import { LoginView } from './components/LoginView';
import { MetricsChart } from './components/MetricsChart';
import { NodeGrid } from './components/NodeGrid';
import { PodTable } from './components/PodTable';
import { RegisterWorkloadModal } from './components/RegisterWorkloadModal';
import { ActiveTab, Sidebar } from './components/Sidebar';
import { StatsStrip } from './components/StatsStrip';
import { ToastContainer, ToastItem } from './components/ToastContainer';
import { RefreshIntervalSec, TopBar } from './components/TopBar';
import { TopologyView } from './components/TopologyView';
import { useI18n } from './i18n';
import { useTheme } from './theme';
import {
  formatBytesMb,
  formatTimestamp,
  formatUptime,
  statusBadgeClass,
  statusDotClass,
} from './utils/format';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { toggleLocale, t } = useI18n();

  // Auth state
  const [token, setToken] = useState<string | null>(() => getSavedToken());
  const [username, setUsername] = useState<string>(() => getSavedUser() || 'admin');
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Cluster data state
  const [overview, setOverview] = useState<ClusterOverview | null>(null);
  const [events, setEvents] = useState<ClusterEvent[]>([]);
  const [metricsHistory, setMetricsHistory] = useState<MetricsHistoryResponse | null>(null);
  const [gateway, setGateway] = useState<ClusterGatewayResponse | null>(null);
  const [gatewayBusyKey, setGatewayBusyKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(0);

  // Navigation & layout state
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalSec>(5);
  const [nodeFilter, setNodeFilter] = useState<string>('all');

  // Action, confirm, register, toast & log drawer
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [confirmStopPod, setConfirmStopPod] = useState<PodInfo | null>(null);
  const [confirmDeletePod, setConfirmDeletePod] = useState<PodInfo | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerBusy, setRegisterBusy] = useState(false);
  const [logTarget, setLogTarget] = useState<PodInfo | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, variant: ToastItem['variant'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((tItem) => tItem.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [ov, evs, hist, gw] = await Promise.all([
        getOverview(),
        getEvents().catch(() => [] as ClusterEvent[]),
        getMetricsHistory().catch(() => null),
        getGateway().catch(() => null),
      ]);
      setOverview(ov);
      setEvents(evs);
      if (hist) setMetricsHistory(hist);
      if (gw) setGateway(gw);
      setErrorMsg(null);
      setLastUpdatedAt(Date.now());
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
    if (refreshInterval === 0) return;
    const timer = window.setInterval(() => {
      void loadData();
    }, refreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [token, refreshInterval, loadData]);

  const handleLogin = async (accessKey: string) => {
    setLoginLoading(true);
    setLoginErr(null);
    try {
      const res = await login(accessKey);
      setToken(res.token);
      setUsername(res.username);
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : t('login.failed'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    setToken(null);
    setOverview(null);
    setLogTarget(null);
  };

  const handleRenewCert = async (node: string) => {
    setGatewayBusyKey(`cert:${node}`);
    try {
      await renewNodeCert(node);
      pushToast(t('toast.certRenewed', { node }), 'success');
      await loadData();
    } catch (err) {
      pushToast(
        t('toast.actionFailed', { err: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      setGatewayBusyKey(null);
    }
  };

  const handleHardenSecurity = async (node: string) => {
    setGatewayBusyKey(`sec:${node}`);
    try {
      await hardenNodeSecurity(node);
      pushToast(t('toast.secHardened', { node }), 'success');
      await loadData();
    } catch (err) {
      pushToast(
        t('toast.actionFailed', { err: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      setGatewayBusyKey(null);
    }
  };

  const executePodAction = async (pod: PodInfo, action: 'start' | 'stop' | 'restart') => {
    const key = `${pod.node}/${pod.name}`;
    setActionBusyKey(key);
    try {
      const res = await podAction(pod.node, pod.name, action);
      pushToast(
        t('toast.actionSuccess', { node: res.node, name: res.name, action: res.action }),
        'success'
      );
      await loadData();
    } catch (err) {
      pushToast(
        t('toast.actionFailed', { err: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      setActionBusyKey(null);
    }
  };

  const handlePodActionRequest = (pod: PodInfo, action: 'start' | 'stop' | 'restart') => {
    if (action === 'stop') {
      setConfirmStopPod(pod);
      return;
    }
    void executePodAction(pod, action);
  };

  const handleRegisterWorkload = async (node: string, spec: ServiceWorkloadSpec) => {
    setRegisterBusy(true);
    try {
      const res = await registerWorkload(node, spec);
      pushToast(t('toast.registered', { node: res.node, name: res.name }), 'success');
      setRegisterOpen(false);
      await loadData();
    } catch (err) {
      pushToast(
        t('toast.registerFailed', { err: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      setRegisterBusy(false);
    }
  };

  const handleDeleteWorkloadConfirm = async (pod: PodInfo) => {
    const key = `${pod.node}/${pod.name}`;
    setActionBusyKey(key);
    try {
      await deleteWorkload(pod.node, pod.name);
      pushToast(t('toast.removed', { node: pod.node, name: pod.name }), 'info');
      await loadData();
    } catch (err) {
      pushToast(
        t('toast.removeFailed', { err: err instanceof Error ? err.message : String(err) }),
        'error'
      );
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleInspectNodePods = (nodeName: string) => {
    setNodeFilter(nodeName);
    setActiveTab('pods');
  };

  const nodes = overview?.nodes ?? [];
  const pods = overview?.pods ?? [];

  const onlineNodes = nodes.filter((n) => n.online).length;
  const runningPods = pods.filter((p) => p.status === 'Running').length;
  const abnormalPods = pods.filter(
    (p) => p.status === 'CrashLoopBackOff' || p.status === 'Unknown'
  ).length;
  const warningEvents = events.filter((e) => e.event_type === 'Warning').length;
  const expiringCerts = (gateway?.certs ?? []).filter((c) => c.days_left < 7).length;

  // Overview quick-glance lists: prioritize non-Running pods, cap at 8
  const overviewPods = useMemo(() => {
    return [...pods]
      .sort((a, b) => {
        const aAbn = a.status !== 'Running' ? 0 : 1;
        const bAbn = b.status !== 'Running' ? 0 : 1;
        if (aAbn !== bAbn) return aAbn - bAbn;
        return (b.memory_mb || 0) - (a.memory_mb || 0);
      })
      .slice(0, 8);
  }, [pods]);

  const overviewEvents = useMemo(() => events.slice(0, 6), [events]);

  if (!token) {
    return (
      <LoginView
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
        t={t}
        onLogin={handleLogin}
        loading={loginLoading}
        error={loginErr}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
        t={t}
        username={username}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          onlineNodes,
          totalNodes: nodes.length,
          runningPods,
          totalPods: pods.length,
          warningEvents,
          expiringCerts,
        }}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 min-w-0 flex-col">
        <TopBar
          t={t}
          activeTab={activeTab}
          onlineNodes={onlineNodes}
          totalNodes={nodes.length}
          abnormalPods={abnormalPods}
          refreshInterval={refreshInterval}
          onChangeRefreshInterval={setRefreshInterval}
          lastUpdatedAt={lastUpdatedAt}
          loading={loading}
          onRefresh={() => void loadData()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-3 px-4 py-3">
          {errorMsg && (
            <div className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {t('err.overviewFailed', { err: errorMsg })}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-3">
              <StatsStrip overview={overview} t={t} />

              {/* Middle: Metrics Chart (7 cols) + Compact Node Status Table (5 cols) */}
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <MetricsChart history={metricsHistory} nodes={nodes} t={t} />
                </div>

                <section className="ops-panel overflow-hidden xl:col-span-5 flex flex-col">
                  <div className="ops-panel-header">
                    <div className="flex items-center gap-2">
                      <Server className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                        {t('nodes.title')}
                      </h2>
                      <span className="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {onlineNodes}/{nodes.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('topology')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        <Share2 className="h-3 w-3" />
                        {t('tab.topology')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('nodes')}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        {t('tab.nodes')}
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto flex-1">
                    <table className="ops-table">
                      <thead>
                        <tr>
                          <th>Node</th>
                          <th>{t('common.memory')}</th>
                          <th>Load</th>
                          <th>Uptime</th>
                          <th className="text-right">Pods</th>
                        </tr>
                      </thead>
                      <tbody>
                        {nodes.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                              {t('nodes.empty')}
                            </td>
                          </tr>
                        ) : (
                          nodes.map((node) => {
                            const memPct =
                              node.mem_total_mb > 0
                                ? Math.min(100, Math.round((node.mem_used_mb / node.mem_total_mb) * 100))
                                : 0;
                            return (
                              <tr key={node.name}>
                                <td>
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                        node.online ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                                      }`}
                                    />
                                    <span className="font-medium text-[var(--text-primary)]">
                                      {node.name}
                                    </span>
                                  </div>
                                  <div className="pl-3 font-mono text-[10px] text-[var(--text-muted)]">
                                    {node.vip}
                                  </div>
                                </td>
                                <td className="min-w-[110px]">
                                  {node.online ? (
                                    <div className="space-y-1">
                                      <div className="flex justify-between font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                                        <span>{formatBytesMb(node.mem_used_mb)}</span>
                                        <span>{memPct}%</span>
                                      </div>
                                      <div className="h-1 w-full overflow-hidden rounded-sm bg-[var(--bg-input)]">
                                        <div
                                          className={`h-full ${
                                            memPct > 85 ? 'bg-rose-500' : 'bg-[var(--accent-primary)]'
                                          }`}
                                          style={{ width: `${memPct}%` }}
                                        />
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-rose-400">{t('common.offline')}</span>
                                  )}
                                </td>
                                <td className="font-mono tabular-nums text-[var(--text-secondary)]">
                                  {node.online ? node.load_1m.toFixed(2) : '-'}
                                </td>
                                <td className="font-mono tabular-nums text-[var(--text-muted)]">
                                  {node.online ? formatUptime(node.uptime_sec) : '-'}
                                </td>
                                <td className="text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleInspectNodePods(node.name)}
                                    className="inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
                                  >
                                    Pods
                                    <ArrowUpRight className="h-2.5 w-2.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Bottom: Quick Pods Glance (7 cols) + Recent Events Stream (5 cols) */}
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                <section className="ops-panel overflow-hidden xl:col-span-7 flex flex-col">
                  <div className="ops-panel-header">
                    <div className="flex items-center gap-2">
                      <Box className="h-3.5 w-3.5 text-emerald-400" />
                      <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                        {t('pods.title')}
                      </h2>
                      <span className="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {runningPods}/{pods.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pods')}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      {t('tab.pods')}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="overflow-x-auto flex-1">
                    <table className="ops-table">
                      <thead>
                        <tr>
                          <th>{t('pods.colName')}</th>
                          <th>{t('pods.colNode')}</th>
                          <th>{t('pods.colStatus')}</th>
                          <th>{t('pods.colMemory')}</th>
                          <th className="text-right">{t('pods.colActions')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overviewPods.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                              {t('pods.empty')}
                            </td>
                          </tr>
                        ) : (
                          overviewPods.map((pod) => {
                            const busy = actionBusyKey === `${pod.node}/${pod.name}`;
                            return (
                              <tr key={`${pod.node}/${pod.name}`}>
                                <td>
                                  <div className="font-medium text-[var(--text-primary)]">{pod.name}</div>
                                  <div className="font-mono text-[10px] text-[var(--text-muted)]">
                                    {pod.namespace} · {pod.unit}
                                  </div>
                                </td>
                                <td className="font-mono text-[var(--text-secondary)]">{pod.node}</td>
                                <td>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${statusBadgeClass(
                                      pod.status
                                    )}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(pod.status)}`} />
                                    {pod.status}
                                  </span>
                                </td>
                                <td className="font-mono tabular-nums text-[var(--text-secondary)]">
                                  {formatBytesMb(pod.memory_mb)}
                                </td>
                                <td className="text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handlePodActionRequest(pod, 'restart')}
                                      title={t('pods.restart')}
                                      className="themed-btn-ghost inline-flex h-6 w-6 items-center justify-center text-[var(--accent-primary)] disabled:opacity-50"
                                    >
                                      <RotateCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setLogTarget(pod)}
                                      title={t('pods.logs')}
                                      className="themed-btn-ghost inline-flex h-6 w-6 items-center justify-center"
                                    >
                                      <Terminal className="h-3 w-3" />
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

                <section className="ops-panel overflow-hidden xl:col-span-5 flex flex-col">
                  <div className="ops-panel-header">
                    <div className="flex items-center gap-2">
                      <Bell className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                        {t('events.title')}
                      </h2>
                      {warningEvents > 0 && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-amber-300">
                          {warningEvents} Warn
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('events')}
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      {t('tab.events')}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] flex-1">
                    {overviewEvents.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                        {t('events.empty')}
                      </div>
                    ) : (
                      overviewEvents.map((ev) => {
                        const isWarn = ev.event_type === 'Warning';
                        return (
                          <div key={ev.id} className="px-3 py-2 text-xs hover:bg-white/[0.02]">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isWarn ? (
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                                )}
                                <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] truncate">
                                  {ev.reason}
                                </span>
                                <span className="text-[11px] text-[var(--text-muted)] truncate">
                                  {ev.involved_object}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                                {formatTimestamp(ev.timestamp * 1000)}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                              <span className="font-mono text-[var(--text-muted)]">[{ev.node}]</span>{' '}
                              {ev.message}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'topology' && (
            <TopologyView
              nodes={nodes}
              theme={theme}
              t={t}
              onInspectNodePods={handleInspectNodePods}
            />
          )}

          {activeTab === 'nodes' && (
            <div className="space-y-3">
              <MetricsChart history={metricsHistory} nodes={nodes} t={t} />
              <NodeGrid
                nodes={nodes}
                theme={theme}
                t={t}
                onSelectNodePods={handleInspectNodePods}
              />
            </div>
          )}

          {activeTab === 'pods' && (
            <PodTable
              pods={pods}
              nodes={nodes}
              nodeFilter={nodeFilter}
              onChangeNodeFilter={setNodeFilter}
              actionBusyKey={actionBusyKey}
              t={t}
              onPodAction={handlePodActionRequest}
              onOpenLogs={(pod) => setLogTarget(pod)}
              onOpenRegister={() => setRegisterOpen(true)}
              onDeleteWorkload={(pod) => setConfirmDeletePod(pod)}
            />
          )}

          {activeTab === 'gateway' && (
            <GatewayView
              gateway={gateway}
              busyKey={gatewayBusyKey}
              t={t}
              onRenewCert={handleRenewCert}
              onHardenSecurity={handleHardenSecurity}
            />
          )}

          {activeTab === 'events' && <EventsView events={events} nodes={nodes} t={t} />}
        </main>
      </div>

      <RegisterWorkloadModal
        open={registerOpen}
        nodes={nodes}
        busy={registerBusy}
        t={t}
        onClose={() => setRegisterOpen(false)}
        onSubmit={handleRegisterWorkload}
      />

      <ConfirmModal
        open={confirmStopPod !== null}
        title={t('pods.stopTitle')}
        description={
          confirmStopPod
            ? t('pods.stopDesc', {
                node: confirmStopPod.node,
                name: confirmStopPod.name,
                unit: confirmStopPod.unit,
              })
            : ''
        }
        confirmLabel={t('pods.stopConfirm')}
        cancelLabel={t('common.cancel')}
        variant="danger"
        busy={
          confirmStopPod !== null &&
          actionBusyKey === `${confirmStopPod.node}/${confirmStopPod.name}`
        }
        onCancel={() => setConfirmStopPod(null)}
        onConfirm={() => {
          if (!confirmStopPod) return;
          const target = confirmStopPod;
          setConfirmStopPod(null);
          void executePodAction(target, 'stop');
        }}
      />

      <ConfirmModal
        open={confirmDeletePod !== null}
        title={t('pods.removeTitle')}
        description={
          confirmDeletePod
            ? t('pods.removeDesc', {
                node: confirmDeletePod.node,
                name: confirmDeletePod.name,
              })
            : ''
        }
        confirmLabel={t('pods.removeConfirm')}
        cancelLabel={t('common.cancel')}
        variant="danger"
        busy={
          confirmDeletePod !== null &&
          actionBusyKey === `${confirmDeletePod.node}/${confirmDeletePod.name}`
        }
        onCancel={() => setConfirmDeletePod(null)}
        onConfirm={() => {
          if (!confirmDeletePod) return;
          const target = confirmDeletePod;
          setConfirmDeletePod(null);
          void handleDeleteWorkloadConfirm(target);
        }}
      />

      <LogDrawer pod={logTarget} t={t} onClose={() => setLogTarget(null)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
