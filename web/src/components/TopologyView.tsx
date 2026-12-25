import { useMemo, useState } from 'react';
import { ArrowRight, Network, Server } from 'lucide-react';
import { NodeInfo } from '../api';
import { TFunction } from '../i18n';
import { ThemeMode } from '../theme';
import {
  formatBytesMb,
  formatUptime,
  getRttColorClass,
  getRttStrokeColor,
  roleBadgeClass,
} from '../utils/format';

interface TopologyViewProps {
  nodes: NodeInfo[];
  theme: ThemeMode;
  t: TFunction;
  onInspectNodePods: (nodeName: string) => void;
}

interface PositionedNode {
  node: NodeInfo;
  x: number;
  y: number;
}

interface TopologyEdge {
  key: string;
  from: PositionedNode;
  to: PositionedNode;
  rttMs: number;
  hasTelemetry: boolean;
}

const CARD_W = 172;
const CARD_H = 68;

function normalizeVip(vip: string): string {
  return vip.split('/')[0].trim();
}

export function TopologyView({ nodes, theme, t, onInspectNodePods }: TopologyViewProps) {
  const [selectedName, setSelectedName] = useState<string | null>(() => nodes[0]?.name ?? null);

  const positioned = useMemo<PositionedNode[]>(() => {
    if (nodes.length === 0) return [];
    const width = 760;
    const height = 440;
    const cx = width / 2;
    const cy = height / 2;

    const masterIdx = nodes.findIndex((n) => n.role === 'master');
    if (masterIdx >= 0 && nodes.length > 1) {
      const master = nodes[masterIdx];
      const others = nodes.filter((_, idx) => idx !== masterIdx);
      const radiusX = 245;
      const radiusY = 148;
      const result: PositionedNode[] = [{ node: master, x: cx, y: cy }];
      others.forEach((n, i) => {
        const angle = (2 * Math.PI * i) / others.length - Math.PI / 2;
        result.push({
          node: n,
          x: cx + Math.cos(angle) * radiusX,
          y: cy + Math.sin(angle) * radiusY,
        });
      });
      return result;
    }

    if (nodes.length === 1) {
      return [{ node: nodes[0], x: cx, y: cy }];
    }

    const radiusX = 235;
    const radiusY = 145;
    return nodes.map((n, i) => {
      const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
      return {
        node: n,
        x: cx + Math.cos(angle) * radiusX,
        y: cy + Math.sin(angle) * radiusY,
      };
    });
  }, [nodes]);

  const byVip = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    positioned.forEach((p) => map.set(normalizeVip(p.node.vip), p));
    return map;
  }, [positioned]);

  const links = useMemo<TopologyEdge[]>(() => {
    const edges: TopologyEdge[] = [];
    const seen = new Set<string>();

    positioned.forEach((src) => {
      const peers = src.node.mesh?.peers ?? [];
      peers.forEach((peer) => {
        const dst = byVip.get(normalizeVip(peer.vip));
        if (!dst || dst.node.name === src.node.name) return;
        const pairKey = [src.node.name, dst.node.name].sort().join('--');
        if (seen.has(pairKey)) return;
        seen.add(pairKey);
        edges.push({
          key: pairKey,
          from: src,
          to: dst,
          rttMs: peer.rtt_ms,
          hasTelemetry: true,
        });
      });
    });

    // Ensure hub-and-spoke mesh backbone links are visible even when a node has no direct mesh_status_url
    const hub = positioned.find((p) => p.node.role === 'master') ?? positioned[0];
    if (hub) {
      positioned.forEach((other) => {
        if (other.node.name === hub.node.name) return;
        const pairKey = [hub.node.name, other.node.name].sort().join('--');
        if (!seen.has(pairKey)) {
          seen.add(pairKey);
          edges.push({
            key: pairKey,
            from: hub,
            to: other,
            rttMs: 0,
            hasTelemetry: false,
          });
        }
      });
    }

    return edges;
  }, [positioned, byVip]);

  const selectedNode = useMemo(() => {
    return nodes.find((n) => n.name === selectedName) ?? nodes[0] ?? null;
  }, [nodes, selectedName]);

  if (nodes.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
        {t('topo.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Interactive SVG Topology */}
        <div className="glass-card rounded-2xl p-4 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Network className="h-4 w-4 text-[var(--accent-primary)]" />
              {t('topo.title')}
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> &lt;30ms
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> &lt;100ms
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> {t('topo.meshTunnel')}
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]">
            <svg viewBox="0 0 760 440" className="h-[360px] w-full sm:h-[430px]">
              <defs>
                <pattern id="mesh-dot-grid" width="22" height="22" patternUnits="userSpaceOnUse">
                  <circle cx="1.5" cy="1.5" r="1" fill="rgba(148, 163, 184, 0.16)" />
                </pattern>
              </defs>
              <rect width="760" height="440" fill="url(#mesh-dot-grid)" />

              {/* Links */}
              {links.map((edge) => {
                const isHighlighted =
                  selectedNode &&
                  (edge.from.node.name === selectedNode.name || edge.to.node.name === selectedNode.name);
                const stroke = edge.hasTelemetry
                  ? getRttStrokeColor(edge.rttMs)
                  : theme === 'aurora'
                    ? '#38bdf8'
                    : '#818cf8';
                const midX = (edge.from.x + edge.to.x) / 2;
                const midY = (edge.from.y + edge.to.y) / 2;

                return (
                  <g key={edge.key}>
                    <line
                      x1={edge.from.x}
                      y1={edge.from.y}
                      x2={edge.to.x}
                      y2={edge.to.y}
                      stroke={stroke}
                      strokeWidth={isHighlighted ? 2.4 : 1.5}
                      strokeOpacity={isHighlighted ? 0.85 : 0.35}
                      strokeDasharray={edge.rttMs > 0 ? undefined : '5 5'}
                    />
                    {edge.rttMs > 0 && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-26}
                          y={-10}
                          width={52}
                          height={20}
                          rx={6}
                          fill="#070b14"
                          stroke={stroke}
                          strokeOpacity={0.65}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#e2e8f0"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {edge.rttMs.toFixed(1)}ms
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Node Cards */}
              {positioned.map(({ node, x, y }) => {
                const isSelected = selectedNode?.name === node.name;
                const memPct =
                  node.mem_total_mb > 0
                    ? Math.min(100, Math.round((node.mem_used_mb / node.mem_total_mb) * 100))
                    : 0;
                const accent = theme === 'aurora' ? '#38bdf8' : '#818cf8';
                const borderStroke = !node.online
                  ? '#fb7185'
                  : isSelected
                    ? accent
                    : 'rgba(148, 163, 184, 0.25)';

                return (
                  <g
                    key={node.name}
                    transform={`translate(${x - CARD_W / 2}, ${y - CARD_H / 2})`}
                    onClick={() => setSelectedName(node.name)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <rect
                        x={-4}
                        y={-4}
                        width={CARD_W + 8}
                        height={CARD_H + 8}
                        rx={17}
                        fill="none"
                        stroke={borderStroke}
                        strokeWidth={1.5}
                        strokeOpacity={0.45}
                      />
                    )}
                    <rect
                      width={CARD_W}
                      height={CARD_H}
                      rx={14}
                      fill={theme === 'aurora' ? '#0d1526' : '#18181b'}
                      stroke={borderStroke}
                      strokeWidth={isSelected ? 2 : 1.2}
                    />
                    {/* Online status dot */}
                    <circle
                      cx={18}
                      cy={22}
                      r={4.5}
                      fill={node.online ? '#34d399' : '#fb7185'}
                    />
                    {/* Full Node Name */}
                    <text
                      x={29}
                      y={25}
                      fill="#f8fafc"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {node.name}
                    </text>
                    {/* Role pill */}
                    <rect
                      x={CARD_W - 56}
                      y={12}
                      width={46}
                      height={18}
                      rx={6}
                      fill="rgba(56, 189, 248, 0.12)"
                      stroke="rgba(56, 189, 248, 0.28)"
                    />
                    <text
                      x={CARD_W - 33}
                      y={21}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#bae6fd"
                      fontSize="9.5"
                      fontWeight="500"
                    >
                      {node.role}
                    </text>
                    {/* VIP & Load */}
                    <text
                      x={14}
                      y={44}
                      fill="#94a3b8"
                      fontSize="10.5"
                      fontFamily="monospace"
                    >
                      {node.vip}
                    </text>
                    <text
                      x={CARD_W - 12}
                      y={44}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {node.online ? `L:${node.load_1m.toFixed(2)}` : 'offline'}
                    </text>
                    {/* Micro memory bar */}
                    <rect
                      x={12}
                      y={54}
                      width={CARD_W - 24}
                      height={4}
                      rx={2}
                      fill="rgba(148, 163, 184, 0.16)"
                    />
                    <rect
                      x={12}
                      y={54}
                      width={((CARD_W - 24) * memPct) / 100}
                      height={4}
                      rx={2}
                      fill={memPct > 85 ? '#fb7185' : accent}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Selected Node Detail */}
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        selectedNode.online ? 'bg-emerald-400' : 'bg-rose-500'
                      }`}
                    />
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {selectedNode.name}
                    </h3>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                    {selectedNode.vip} · {selectedNode.hostname || '-'}
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${roleBadgeClass(
                    selectedNode.role,
                    theme
                  )}`}
                >
                  {selectedNode.role}
                </span>
              </div>

              {selectedNode.online ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5">
                      <div className="text-[11px] text-[var(--text-muted)]">Load (1m)</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {selectedNode.load_1m.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5">
                      <div className="text-[11px] text-[var(--text-muted)]">Uptime</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {formatUptime(selectedNode.uptime_sec)}
                      </div>
                    </div>
                    <div className="col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5">
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                        <span>{t('common.memory')}</span>
                        <span className="font-mono tabular-nums">
                          {formatBytesMb(selectedNode.mem_used_mb)} / {formatBytesMb(selectedNode.mem_total_mb)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">Mesh Peers</div>
                    {(selectedNode.mesh?.peers ?? []).length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)]">{t('topo.noTelemetry')}</div>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {selectedNode.mesh?.peers.map((peer) => (
                          <div
                            key={peer.vip}
                            className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-mono text-[var(--text-secondary)]">{peer.vip}</span>
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${getRttColorClass(
                                peer.rtt_ms
                              )}`}
                            >
                              {peer.rtt_ms > 0 ? `${peer.rtt_ms.toFixed(1)} ms` : '-'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 break-all">
                  {t('topo.offlineErr', { err: selectedNode.error || t('topo.agentUnreachable') })}
                </div>
              )}

              <button
                type="button"
                onClick={() => onInspectNodePods(selectedNode.name)}
                className="themed-btn-primary mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
              >
                {t('topo.inspectPods', { node: selectedNode.name })}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="text-xs text-[var(--text-muted)]">{t('topo.selectNode')}</div>
          )}
        </div>
      </div>

      {/* Peer RTT Matrix */}
      <div className="glass-card rounded-2xl p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Server className="h-4 w-4 text-[var(--accent-primary)]" />
          {t('topo.matrixTitle')}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">{t('topo.sourceNode')}</th>
                {nodes.map((col) => (
                  <th key={col.name} className="px-3 py-2 font-medium font-mono">
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {nodes.map((row) => (
                <tr key={row.name}>
                  <td className="px-3 py-2.5 font-medium text-[var(--text-primary)]">{row.name}</td>
                  {nodes.map((col) => {
                    if (row.name === col.name) {
                      return (
                        <td key={col.name} className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                          —
                        </td>
                      );
                    }
                    const peer = row.mesh?.peers.find(
                      (p) => normalizeVip(p.vip) === normalizeVip(col.vip)
                    );
                    if (!peer) {
                      return (
                        <td key={col.name} className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                          N/A
                        </td>
                      );
                    }
                    return (
                      <td key={col.name} className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] ${getRttColorClass(
                            peer.rtt_ms
                          )}`}
                        >
                          {peer.rtt_ms > 0 ? `${peer.rtt_ms.toFixed(1)}ms` : '-'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
