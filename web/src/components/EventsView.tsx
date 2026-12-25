import { useMemo, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Search } from 'lucide-react';
import { ClusterEvent, NodeInfo } from '../api';
import { formatTimestamp } from '../utils/format';

interface EventsViewProps {
  events: ClusterEvent[];
  nodes: NodeInfo[];
}

export function EventsView({ events, nodes }: EventsViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'Normal' | 'Warning'>('all');
  const [nodeFilter, setNodeFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState<string>('');

  const filtered = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return events.filter((ev) => {
      if (typeFilter !== 'all' && ev.event_type !== typeFilter) return false;
      if (nodeFilter !== 'all' && ev.node !== nodeFilter) return false;
      if (kw) {
        const hit =
          ev.involved_object.toLowerCase().includes(kw) ||
          ev.reason.toLowerCase().includes(kw) ||
          ev.message.toLowerCase().includes(kw) ||
          ev.namespace.toLowerCase().includes(kw);
        if (!hit) return false;
      }
      return true;
    });
  }, [events, typeFilter, nodeFilter, searchText]);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Bell className="h-4 w-4 text-[var(--accent-primary)]" />
          集群事件流 (Events)
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-0.5 text-[11px] font-normal text-[var(--text-muted)]">
            {filtered.length}
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜索对象 / 原因 / 消息..."
              className="themed-input rounded-lg py-1.5 pl-8 pr-3 text-xs placeholder:text-[var(--text-muted)]"
            />
          </div>

          <select
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            aria-label="按节点过滤事件"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">全部节点</option>
            {nodes.map((n) => (
              <option key={n.name} value={n.name}>
                {n.name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'Normal' | 'Warning')}
            aria-label="按类型过滤事件"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">全部级别</option>
            <option value="Normal">Normal</option>
            <option value="Warning">Warning</option>
          </select>
        </div>
      </div>

      <div className="glass-card overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">时间</th>
              <th className="px-4 py-3 font-medium">级别</th>
              <th className="px-4 py-3 font-medium">原因</th>
              <th className="px-4 py-3 font-medium">对象</th>
              <th className="px-4 py-3 font-medium">节点</th>
              <th className="px-4 py-3 font-medium">详情</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[var(--text-muted)]">
                  暂无集群事件记录
                </td>
              </tr>
            ) : (
              filtered.map((ev) => {
                const isWarn = ev.event_type === 'Warning';
                return (
                  <tr key={ev.id} className="transition hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatTimestamp(ev.timestamp * 1000)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          isWarn
                            ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {isWarn ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-primary)]">{ev.reason}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-[var(--text-primary)]">{ev.involved_object}</span>
                      {ev.namespace !== '-' && (
                        <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                          ({ev.namespace})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">{ev.node}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{ev.message}</td>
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
