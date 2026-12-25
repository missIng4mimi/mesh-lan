import { useCallback, useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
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
import { StatsStrip } from './components/StatsStrip';
import { ToastContainer, ToastItem } from './components/ToastContainer';
import { ActiveTab, RefreshIntervalSec, TopBar } from './components/TopBar';
import { TopologyView } from './components/TopologyView';
import { useI18n } from './i18n';
import { useTheme } from './theme';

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

  // Navigation & filter state
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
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

  const nodes = overview?.nodes ?? [];
  const pods = overview?.pods ?? [];

  return (
    <div className="min-h-screen">
      <TopBar
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
        t={t}
        username={username}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        lastUpdatedAt={lastUpdatedAt}
        loading={loading}
        onRefresh={() => void loadData()}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {t('err.overviewFailed', { err: errorMsg })}
          </div>
        )}

        {activeTab === 'overview' && (
          <>
            <StatsStrip overview={overview} t={t} />

            <MetricsChart history={metricsHistory} nodes={nodes} t={t} />

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('topology')}
                className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
              >
                <Share2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                {t('topo.openBtn')}
              </button>
            </div>

            <NodeGrid
              nodes={nodes}
              theme={theme}
              t={t}
              onSelectNodePods={handleInspectNodePods}
            />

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
          </>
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
          <div className="space-y-6">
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
