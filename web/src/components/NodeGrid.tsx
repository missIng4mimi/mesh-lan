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
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          <Server className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          {t('nodes.title')}
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[10px] font-normal tabular-nums text-[var(--text-muted)]">
            {nodes.length}
          </span>
        </h2>
      </div>

      {nodes.length === 0 ? (
        <div className="ops-panel p-6 text-center text-xs text-[var(--text-muted)]">
          {t('nodes.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {nodes.map((node) => {
            const memPct =
              node.mem_total_mb > 0
                ? Math.min(100, Math.round((node.mem_used_mb / node.mem_total_mb) * 100))
                : 0;

            return (
              <div
                key={node.name}
                className="ops-panel ops-panel-hover flex flex-col justify-between p-3 space-y-2.5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            node.online ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                          }`}
                        />
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {node.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
                        {node.vip}
                        {node.hostname ? ` · ${node.hostname}` : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${roleBadgeClass(
                        node.role,
                        theme
                      )}`}
                    >
                      {node.role}
                    </span>
                  </div>

                  {node.online ? (
                    <>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{t('common.memory')}</span>
                          <span className="font-mono tabular-nums">
                            {formatBytesMb(node.mem_used_mb)} / {formatBytesMb(node.mem_total_mb)} ({memPct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[var(--bg-input)]">
                          <div
                            className={`h-full transition-all duration-300 ${
                              memPct > 85 ? 'bg-rose-500' : 'bg-[var(--accent-primary)]'
                            }`}
                            style={{ width: `${memPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] tabular-nums">
                        <div className="flex items-center justify-between rounded bg-[var(--bg-input)] px-2 py-1">
                          <span className="text-[var(--text-muted)]">Load</span>
                          <span className="font-mono text-[var(--text-primary)]">
                            {node.load_1m.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded bg-[var(--bg-input)] px-2 py-1">
                          <span className="text-[var(--text-muted)]">Up</span>
                          <span className="font-mono text-[var(--text-primary)]">
                            {formatUptime(node.uptime_sec)}
                          </span>
                        </div>
                      </div>

                      {node.mesh && node.mesh.peers.length > 0 && (
                        <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                            Mesh Peers RTT
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {node.mesh.peers.map((peer) => (
                              <span
                                key={peer.vip}
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${getRttColorClass(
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
                    <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-300 break-all">
                      {t('topo.offlineErr', { err: node.error || t('topo.agentUnreachable') })}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectNodePods(node.name)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    {t('nodes.viewPods')}
                    <ArrowUpRight className="h-3 w-3" />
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
