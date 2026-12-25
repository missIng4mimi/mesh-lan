import { Activity, Box, Cpu, Server } from 'lucide-react';
import { ClusterOverview } from '../api';
import { TFunction } from '../i18n';

interface StatsStripProps {
  overview: ClusterOverview | null;
  t: TFunction;
}

export function StatsStrip({ overview, t }: StatsStripProps) {
  const nodes = overview?.nodes ?? [];
  const pods = overview?.pods ?? [];

  const onlineNodes = nodes.filter((n) => n.online).length;
  const runningPods = pods.filter((p) => p.status === 'Running').length;
  const abnormalPods = pods.filter(
    (p) => p.status === 'CrashLoopBackOff' || p.status === 'Unknown'
  ).length;
  const totalMemMb = nodes.reduce((acc, n) => acc + (n.mem_total_mb || 0), 0);
  const usedMemMb = nodes.reduce((acc, n) => acc + (n.mem_used_mb || 0), 0);
  const memPct = totalMemMb > 0 ? Math.min(100, Math.round((usedMemMb / totalMemMb) * 100)) : 0;

  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="ops-panel ops-panel-hover p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span>{t('stats.onlineNodes')}</span>
          <Server className="h-3.5 w-3.5 text-sky-400" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-xl font-semibold text-[var(--text-primary)]">{onlineNodes}</span>
          <span className="font-mono text-xs text-[var(--text-muted)]">/ {nodes.length}</span>
        </div>
        <div className="mt-1 text-[11px] text-[var(--text-muted)]">
          {nodes.length > 0 && onlineNodes === nodes.length
            ? t('stats.allHealthy')
            : t('stats.nodesOffline', { count: nodes.length - onlineNodes })}
        </div>
      </div>

      <div className="ops-panel ops-panel-hover p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span>{t('stats.runningPods')}</span>
          <Box className="h-3.5 w-3.5 text-emerald-400" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-xl font-semibold text-[var(--text-primary)]">{runningPods}</span>
          <span className="font-mono text-xs text-[var(--text-muted)]">/ {pods.length}</span>
        </div>
        <div className="mt-1 text-[11px] text-[var(--text-muted)] truncate">
          {t('stats.managedUnits')}
        </div>
      </div>

      <div className="ops-panel ops-panel-hover p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span>{t('stats.clusterMemory')}</span>
          <Cpu className="h-3.5 w-3.5 text-indigo-400" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
          <span className="text-xl font-semibold text-[var(--text-primary)]">
            {(usedMemMb / 1024).toFixed(1)}
          </span>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            / {(totalMemMb / 1024).toFixed(1)} GiB ({memPct}%)
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-[var(--bg-input)]">
          <div
            className={`h-full transition-all duration-300 ${
              memPct > 85 ? 'bg-rose-500' : 'bg-[var(--accent-primary)]'
            }`}
            style={{ width: `${memPct}%` }}
          />
        </div>
      </div>

      <div className="ops-panel ops-panel-hover p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span>{t('stats.abnormalServices')}</span>
          <Activity
            className={`h-3.5 w-3.5 ${
              abnormalPods > 0 ? 'animate-pulse text-rose-400' : 'text-emerald-400'
            }`}
          />
        </div>
        <div className="mt-1.5 flex items-center gap-2 tabular-nums">
          <span
            className={`text-xl font-semibold ${
              abnormalPods > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {abnormalPods}
          </span>
          {abnormalPods > 0 && (
            <span className="rounded border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
              {t('stats.needsAttention')}
            </span>
          )}
        </div>
        <div className="mt-1 text-[11px] text-[var(--text-muted)] truncate">
          {abnormalPods > 0 ? t('stats.hasCrash') : t('stats.noCrash')}
        </div>
      </div>
    </section>
  );
}
