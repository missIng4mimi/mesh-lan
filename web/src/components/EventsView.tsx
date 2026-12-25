import { useMemo, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Search } from 'lucide-react';
import { ClusterEvent, NodeInfo } from '../api';
import { TFunction } from '../i18n';
import { formatTimestamp } from '../utils/format';

interface EventsViewProps {
  events: ClusterEvent[];
  nodes: NodeInfo[];
  t: TFunction;
}

export function EventsView({ events, nodes, t }: EventsViewProps) {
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
    <section className="ops-panel overflow-hidden">
      <div className="ops-panel-header flex-wrap gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <Bell className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          {t('events.title')}
          <span className="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[10px] font-normal tabular-nums text-[var(--text-muted)]">
            {filtered.length}
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('events.searchPlaceholder')}
              className="themed-input h-7 py-1 pl-7 pr-2.5 text-xs placeholder:text-[var(--text-muted)]"
            />
          </div>

          <select
            value={nodeFilter}
            onChange={(e) => setNodeFilter(e.target.value)}
            aria-label="Filter events by node"
            className="themed-input h-7 px-2 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">{t('common.allNodes')}</option>
            {nodes.map((n) => (
              <option key={n.name} value={n.name}>
                {n.name}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'Normal' | 'Warning')}
            aria-label="Filter events by level"
            className="themed-input h-7 px-2 text-xs text-[var(--text-secondary)]"
          >
            <option value="all">{t('events.allTypes')}</option>
            <option value="Normal">Normal</option>
            <option value="Warning">Warning</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="ops-table">
          <thead>
            <tr>
              <th>{t('events.colTime')}</th>
              <th>{t('events.colType')}</th>
              <th>{t('events.colReason')}</th>
              <th>{t('events.colObject')}</th>
              <th>{t('events.colNode')}</th>
              <th>{t('events.colMessage')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[var(--text-muted)]">
                  {t('events.empty')}
                </td>
              </tr>
            ) : (
              filtered.map((ev) => {
                const isWarn = ev.event_type === 'Warning';
                return (
                  <tr key={ev.id}>
                    <td className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {formatTimestamp(ev.timestamp * 1000)}
                    </td>
                    <td>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          isWarn
                            ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {isWarn ? (
                          <AlertTriangle className="h-2.5 w-2.5" />
                        ) : (
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        )}
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="font-mono text-[var(--text-primary)]">{ev.reason}</td>
                    <td>
                      <span className="font-medium text-[var(--text-primary)]">{ev.involved_object}</span>
                      {ev.namespace !== '-' && (
                        <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                          ({ev.namespace})
                        </span>
                      )}
                    </td>
                    <td className="font-mono text-[var(--text-secondary)]">{ev.node}</td>
                    <td className="text-[var(--text-secondary)]">{ev.message}</td>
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
