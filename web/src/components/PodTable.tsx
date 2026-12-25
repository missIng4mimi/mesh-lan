import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Box,
  HeartPulse,
  Play,
  Plus,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import { NodeInfo, PodInfo } from '../api';
import { TFunction } from '../i18n';
import {
  formatBytesMb,
  statusBadgeClass,
  statusDotClass,
} from '../utils/format';

type SortKey = 'name' | 'status' | 'memory';
type SortDir = 'asc' | 'desc';

interface PodTableProps {
  pods: PodInfo[];
  nodes: NodeInfo[];
  nodeFilter: string;
  onChangeNodeFilter: (node: string) => void;
  actionBusyKey: string | null;
  t: TFunction;
  onPodAction: (pod: PodInfo, action: 'start' | 'stop' | 'restart') => void;
  onOpenLogs: (pod: PodInfo) => void;
  onOpenRegister: () => void;
  onDeleteWorkload: (pod: PodInfo) => void;
}

export function PodTable({
  pods,
  nodes,
  nodeFilter,
  onChangeNodeFilter,
  actionBusyKey,
  t,
  onPodAction,
  onOpenLogs,
  onOpenRegister,
  onDeleteWorkload,
}: PodTableProps) {
  const [searchText, setSearchText] = useState('');
  const [namespaceFilter, setNamespaceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const namespaces = useMemo(() => {
    const set = new Set<string>();
    pods.forEach((p) => {
      if (p.namespace) set.add(p.namespace);
    });
    return Array.from(set).sort();
  }, [pods]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'memory' ? 'desc' : 'asc');
    }
  };

  const filteredAndSortedPods = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    const list = pods.filter((p) => {
      if (nodeFilter !== 'all' && p.node !== nodeFilter) return false;
      if (namespaceFilter !== 'all' && p.namespace !== namespaceFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (kw) {
        const labelStr = Object.entries(p.labels ?? {})
          .map(([k, v]) => `${k}=${v}`)
          .join(' ')
          .toLowerCase();
        const hit =
          p.name.toLowerCase().includes(kw) ||
          p.unit.toLowerCase().includes(kw) ||
          p.namespace.toLowerCase().includes(kw) ||
          p.kind.toLowerCase().includes(kw) ||
          p.node.toLowerCase().includes(kw) ||
          labelStr.includes(kw);
        if (!hit) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortKey === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else {
        cmp = (a.memory_mb || 0) - (b.memory_mb || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [pods, nodeFilter, namespaceFilter, statusFilter, searchText, sortKey, sortDir]);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Box className="h-4 w-4 text-emerald-400" />
          {t('pods.title')}
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-0.5 text-[11px] font-normal tabular-nums text-[var(--text-muted)]">
            {filteredAndSortedPods.length} / {pods.length}
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('pods.searchPlaceholder')}
              className="themed-input rounded-lg py-1.5 pl-8 pr-3 text-xs placeholder:text-[var(--text-muted)]"
            />
          </div>

          <select
            value={nodeFilter}
            onChange={(e) => onChangeNodeFilter(e.target.value)}
            aria-label="Filter by node"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">{t('common.allNodes')}</option>
            {nodes.map((n) => (
              <option key={n.name} value={n.name}>
                {n.name}
              </option>
            ))}
          </select>

          <select
            value={namespaceFilter}
            onChange={(e) => setNamespaceFilter(e.target.value)}
            aria-label="Filter by namespace"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">{t('common.allNamespaces')}</option>
            {namespaces.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">{t('common.allStatuses')}</option>
            <option value="Running">Running</option>
            <option value="Stopped">Stopped</option>
            <option value="Pending">Pending</option>
            <option value="CrashLoopBackOff">CrashLoopBackOff</option>
          </select>

          <button
            type="button"
            onClick={onOpenRegister}
            className="themed-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('pods.registerBtn')}
          </button>
        </div>
      </div>

      <div className="glass-card overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  {t('pods.colName')}
                  <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{t('pods.colNamespace')}</th>
              <th className="px-4 py-3 font-medium">{t('pods.colNode')}</th>
              <th className="px-4 py-3 font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('status')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  {t('pods.colStatus')}
                  <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{t('pods.colRestarts')}</th>
              <th className="px-4 py-3 font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('memory')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  {t('pods.colMemory')}
                  <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-3 font-medium">{t('pods.colPid')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('pods.colActions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filteredAndSortedPods.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-[var(--text-muted)]">
                  {t('pods.empty')}
                </td>
              </tr>
            ) : (
              filteredAndSortedPods.map((pod) => {
                const busy = actionBusyKey === `${pod.node}/${pod.name}`;
                const labelEntries = Object.entries(pod.labels ?? {});
                const probeStatus = pod.probe_status || 'None';

                return (
                  <tr
                    key={`${pod.node}/${pod.name}`}
                    className="transition hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{pod.name}</span>
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                          {pod.kind}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">{pod.unit}</div>
                      {labelEntries.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {labelEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-primary)]"
                            >
                              {k}={v}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{pod.namespace}</td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">{pod.node}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(
                            pod.status
                          )}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(pod.status)}`} />
                          {pod.status}
                        </span>
                        {probeStatus !== 'None' && (
                          <span
                            title={pod.probe_message || undefined}
                            className={`inline-flex w-fit items-center gap-1 text-[10px] ${
                              probeStatus === 'Healthy' ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            <HeartPulse className="h-3 w-3" />
                            Probe: {probeStatus}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                      {pod.restart_count ?? 0}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatBytesMb(pod.memory_mb)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-muted)]">
                      {pod.pid || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {pod.status !== 'Running' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onPodAction(pod, 'start')}
                            title={t('pods.start')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" /> {t('pods.start')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onPodAction(pod, 'restart')}
                          title={t('pods.restart')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-1 text-[11px] text-[var(--accent-primary)] hover:brightness-110 disabled:opacity-50"
                        >
                          <RotateCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} /> {t('pods.restart')}
                        </button>
                        {pod.status === 'Running' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onPodAction(pod, 'stop')}
                            title={t('pods.stop')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Square className="h-3 w-3" /> {t('pods.stop')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenLogs(pod)}
                          title={t('pods.logs')}
                          className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                        >
                          <Terminal className="h-3 w-3" /> {t('pods.logs')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteWorkload(pod)}
                          title={t('pods.removeTitle')}
                          className="themed-btn-ghost inline-flex items-center rounded-lg p-1.5 text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
  );
}
