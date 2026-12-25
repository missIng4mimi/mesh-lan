import { useCallback, useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import {
  clearAuth,
  ClusterEvent,
  ClusterOverview,
  deleteWorkload,
  getEvents,
  getMetricsHistory,
  getOverview,
  getSavedToken,
  getSavedUser,
  login,
  MetricsHistoryResponse,
  podAction,
  PodInfo,
  registerWorkload,
  ServiceWorkloadSpec,
} from './api';
import { ConfirmModal } from './components/ConfirmModal';
import { EventsView } from './components/EventsView';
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
import { useTheme } from './theme';

export default function App() {
  const { theme, toggleTheme } = useTheme();

  // Auth state
  const [token, setToken] = useState<string | null>(() => getSavedToken());
  const [username, setUsername] = useState<string>(() => getSavedUser() || 'admin');
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Cluster data state
  const [overview, setOverview] = useState<ClusterOverview | null>(null);
  const [events, setEvents] = useState<ClusterEvent[]>([]);
  const [metricsHistory, setMetricsHistory] = useState<MetricsHistoryResponse | null>(null);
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
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [ov, evs, hist] = await Promise.all([
        getOverview(),
        getEvents().catch(() => [] as ClusterEvent[]),
        getMetricsHistory().catch(() => null),
      ]);
      setOverview(ov);
      setEvents(evs);
      if (hist) setMetricsHistory(hist);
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
      setLoginErr(err instanceof Error ? err.message : '登录失败');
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

  const executePodAction = async (pod: PodInfo, action: 'start' | 'stop' | 'restart') => {
    const key = `${pod.node}/${pod.name}`;
    setActionBusyKey(key);
    try {
      const res = await podAction(pod.node, pod.name, action);
      pushToast(`${res.node} / ${res.name}: ${res.action} 成功`, 'success');
      await loadData();
    } catch (err) {
      pushToast(`操作失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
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
      pushToast(`${res.node} / ${res.name}: 已接入托管`, 'success');
      setRegisterOpen(false);
      await loadData();
    } catch (err) {
      pushToast(`接入失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setRegisterBusy(false);
    }
  };

  const handleDeleteWorkloadConfirm = async (pod: PodInfo) => {
    const key = `${pod.node}/${pod.name}`;
    setActionBusyKey(key);
    try {
      await deleteWorkload(pod.node, pod.name);
      pushToast(`已从 ${pod.node} 移除托管服务 ${pod.name}`, 'info');
      await loadData();
    } catch (err) {
      pushToast(`移除失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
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
            获取集群状态失败: {errorMsg}
          </div>
        )}

        {activeTab === 'overview' && (
          <>
            <StatsStrip overview={overview} />

            <MetricsChart history={metricsHistory} nodes={nodes} />

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setActiveTab('topology')}
                className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
              >
                <Share2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                打开 Mesh 交互拓扑视图
              </button>
            </div>

            <NodeGrid
              nodes={nodes}
              theme={theme}
              onSelectNodePods={handleInspectNodePods}
            />

            <PodTable
              pods={pods}
              nodes={nodes}
              nodeFilter={nodeFilter}
              onChangeNodeFilter={setNodeFilter}
              actionBusyKey={actionBusyKey}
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
            onInspectNodePods={handleInspectNodePods}
          />
        )}

        {activeTab === 'nodes' && (
          <div className="space-y-6">
            <MetricsChart history={metricsHistory} nodes={nodes} />
            <NodeGrid
              nodes={nodes}
              theme={theme}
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
            onPodAction={handlePodActionRequest}
            onOpenLogs={(pod) => setLogTarget(pod)}
            onOpenRegister={() => setRegisterOpen(true)}
            onDeleteWorkload={(pod) => setConfirmDeletePod(pod)}
          />
        )}

        {activeTab === 'events' && <EventsView events={events} nodes={nodes} />}
      </main>

      <RegisterWorkloadModal
        open={registerOpen}
        nodes={nodes}
        busy={registerBusy}
        onClose={() => setRegisterOpen(false)}
        onSubmit={handleRegisterWorkload}
      />

      <ConfirmModal
        open={confirmStopPod !== null}
        title="确认停止服务"
        description={
          confirmStopPod
            ? `确定要停止节点 ${confirmStopPod.node} 上的 ${confirmStopPod.name} (${confirmStopPod.unit}) 吗？`
            : ''
        }
        confirmLabel="确认停止"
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
        title="移除服务托管"
        description={
          confirmDeletePod
            ? `确定从 ${confirmDeletePod.node} 的控制面托管列表中移除 ${confirmDeletePod.name} 吗？（不会停止底层 systemd 服务本身）`
            : ''
        }
        confirmLabel="确认移除"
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

      <LogDrawer pod={logTarget} onClose={() => setLogTarget(null)} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
