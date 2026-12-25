import { ArrowUpRight, Server } from 'lucide-react';
import { NodeInfo } from '../api';
import { TFunction } from '../i18n';
import { ThemeMode } from '../theme';
import {
  formatBytesMb,
  formatUptime,
  getRttColorClass,
  roleBadgeClass,
} from '../utils/format';

interface NodeGridProps {
  nodes: NodeInfo[];
  theme: ThemeMode;
  t: TFunction;
  onSelectNodePods: (nodeName: string) => void;
}

export function NodeGrid({ nodes, theme, t, onSelectNodePods }: NodeGridProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Server className="h-4 w-4 text-[var(--accent-primary)]" />
          {t('nodes.title')}
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 py-0.5 text-[11px] font-normal tabular-nums text-[var(--text-muted)]">
            {nodes.length}
          </span>
        </h2>
      </div>

      {nodes.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
          {t('nodes.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {nodes.map((node) => {
            const memPct =
              node.mem_total_mb > 0
                ? Math.min(100, Math.round((node.mem_used_mb / node.mem_total_mb) * 100))
                : 0;

            return (
              <div
                key={node.name}
                className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4 space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            node.online ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                          }`}
                        />
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {node.name}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                        {node.vip}
                        {node.hostname ? ` · ${node.hostname}` : ''}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${roleBadgeClass(
                        node.role,
                        theme
                      )}`}
                    >
                      {node.role}
                    </span>
                  </div>

                  {node.online ? (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                          <span>{t('common.memory')}</span>
                          <span className="font-mono tabular-nums">
                            {formatBytesMb(node.mem_used_mb)} / {formatBytesMb(node.mem_total_mb)} ({memPct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              memPct > 85 ? 'bg-rose-500' : 'bg-[var(--accent-primary)]'
                            }`}
                            style={{ width: `${memPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span className="font-mono">Load: {node.load_1m.toFixed(2)}</span>
                        <span className="font-mono">Up: {formatUptime(node.uptime_sec)}</span>
                      </div>

                      {node.mesh && node.mesh.peers.length > 0 && (
                        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                          <div className="text-[11px] text-[var(--text-muted)]">Mesh Peers RTT</div>
                          <div className="flex flex-wrap gap-1.5">
                            {node.mesh.peers.map((peer) => (
                              <span
                                key={peer.vip}
                                className={`rounded border px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${getRttColorClass(
                                  peer.rtt_ms
                                )}`}
                              >
                                {peer.vip.replace('10.99.0.', '.')} {peer.rtt_ms > 0 ? `${peer.rtt_ms.toFixed(1)}ms` : '-'}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300 break-all">
                      {t('topo.offlineErr', { err: node.error || t('topo.agentUnreachable') })}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectNodePods(node.name)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    {t('nodes.viewPods')}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
