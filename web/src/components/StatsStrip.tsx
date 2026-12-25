import { Activity, Box, Cpu, Server } from 'lucide-react';
import { ClusterOverview } from '../api';

interface StatsStripProps {
  overview: ClusterOverview | null;
}

export function StatsStrip({ overview }: StatsStripProps) {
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
    <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div className="glass-card glass-card-hover rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>在线节点 (Nodes)</span>
          <Server className="h-4 w-4 text-[var(--accent-primary)]" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold text-[var(--text-primary)]">{onlineNodes}</span>
          <span className="text-xs text-[var(--text-muted)]">/ {nodes.length}</span>
        </div>
        <div className="mt-2 text-[11px] text-[var(--text-muted)]">
          {nodes.length > 0 && onlineNodes === nodes.length
            ? '全节点健康在线'
            : `${nodes.length - onlineNodes} 个节点离线`}
        </div>
      </div>

      <div className="glass-card glass-card-hover rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>运行中 Pods</span>
          <Box className="h-4 w-4 text-emerald-400" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold text-[var(--text-primary)]">{runningPods}</span>
          <span className="text-xs text-[var(--text-muted)]">/ {pods.length}</span>
        </div>
        <div className="mt-2 text-[11px] text-[var(--text-muted)]">
          跨节点受管 systemd / 服务单元
        </div>
      </div>

      <div className="glass-card glass-card-hover rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>集群内存占用</span>
          <Cpu className="h-4 w-4 text-sky-400" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold text-[var(--text-primary)]">
            {(usedMemMb / 1024).toFixed(1)}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            / {(totalMemMb / 1024).toFixed(1)} GiB ({memPct}%)
          </span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              memPct > 85 ? 'bg-rose-500' : 'bg-[var(--accent-primary)]'
            }`}
            style={{ width: `${memPct}%` }}
          />
        </div>
      </div>

      <div className="glass-card glass-card-hover rounded-2xl p-4">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>异常服务</span>
          <Activity
            className={`h-4 w-4 ${abnormalPods > 0 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`}
          />
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <span
            className={`text-2xl font-semibold ${
              abnormalPods > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {abnormalPods}
          </span>
          {abnormalPods > 0 && (
            <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-300">
              需关注
            </span>
          )}
        </div>
        <div className="mt-2 text-[11px] text-[var(--text-muted)]">
          {abnormalPods > 0 ? '存在 CrashLoopBackOff 或未知状态' : '当前无异常崩溃服务'}
        </div>
      </div>
    </section>
  );
}
