import { useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import { MetricsHistoryResponse, NodeInfo } from '../api';
import { TFunction } from '../i18n';
import { formatTimestamp } from '../utils/format';

interface MetricsChartProps {
  history: MetricsHistoryResponse | null;
  nodes: NodeInfo[];
  t: TFunction;
}

export function MetricsChart({ history, nodes, t }: MetricsChartProps) {
  const nodeNames = useMemo(() => {
    const fromNodes = nodes.map((n) => n.name);
    if (fromNodes.length > 0) return fromNodes;
    return Object.keys(history?.nodes ?? {});
  }, [nodes, history]);

  const [selectedNode, setSelectedNode] = useState<string>(() => nodeNames[0] || '');

  const activeNode = useMemo(() => {
    if (selectedNode && nodeNames.includes(selectedNode)) return selectedNode;
    return nodeNames[0] || '';
  }, [selectedNode, nodeNames]);

  const points = useMemo(() => {
    if (!history || !activeNode) return [];
    return history.nodes[activeNode] ?? [];
  }, [history, activeNode]);

  const { memPath, loadPath, latestMemPct, latestLoad } = useMemo(() => {
    if (points.length === 0) {
      return { memPath: '', loadPath: '', latestMemPct: 0, latestLoad: 0 };
    }
    const width = 560;
    const height = 140;
    const padX = 12;
    const padY = 14;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const maxLoad = Math.max(2.0, ...points.map((p) => p.load_1m));

    const memCoords = points.map((p, i) => {
      const x = points.length === 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
      const pct = p.mem_total_mb > 0 ? Math.min(100, (p.mem_used_mb / p.mem_total_mb) * 100) : 0;
      const y = padY + innerH - (pct / 100) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const loadCoords = points.map((p, i) => {
      const x = points.length === 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
      const y = padY + innerH - (Math.min(maxLoad, p.load_1m) / maxLoad) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const last = points[points.length - 1];
    const lastMem =
      last.mem_total_mb > 0 ? Math.round((last.mem_used_mb / last.mem_total_mb) * 100) : 0;

    return {
      memPath: `M ${memCoords.join(' L ')}`,
      loadPath: `M ${loadCoords.join(' L ')}`,
      latestMemPct: lastMem,
      latestLoad: last.load_1m,
    };
  }, [points]);

  return (
    <section className="glass-card rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('metrics.title')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              {t('metrics.memory')}:{' '}
              <strong className="font-mono text-[var(--text-primary)]">{latestMemPct}%</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t('metrics.load')}:{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {latestLoad.toFixed(2)}
              </strong>
            </span>
          </div>

          <select
            value={activeNode}
            onChange={(e) => setSelectedNode(e.target.value)}
            aria-label="Select trend node"
            className="themed-input rounded-lg px-2.5 py-1 text-xs text-[var(--text-secondary)]"
          >
            {nodeNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {points.length < 2 ? (
        <div className="flex h-36 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] text-xs text-[var(--text-muted)]">
          {t('metrics.collecting')}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2">
          <svg viewBox="0 0 560 140" className="h-36 w-full">
            <line x1="12" y1="35" x2="548" y2="35" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
            <line x1="12" y1="70" x2="548" y2="70" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
            <line x1="12" y1="105" x2="548" y2="105" stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />

            <path d={memPath} fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
            <path d={loadPath} fill="none" stroke="#34d399" strokeWidth="2.0" strokeLinecap="round" />
          </svg>
          <div className="flex justify-between px-2 text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
            <span>{formatTimestamp(points[0].timestamp * 1000)}</span>
            <span>{t('metrics.samples', { count: points.length })}</span>
            <span>{formatTimestamp(points[points.length - 1].timestamp * 1000)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
