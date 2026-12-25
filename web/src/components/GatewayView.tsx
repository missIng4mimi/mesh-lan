import { Globe, Lock, RefreshCw, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ClusterGatewayResponse } from '../api';
import { TFunction } from '../i18n';

interface GatewayViewProps {
  gateway: ClusterGatewayResponse | null;
  busyKey: string | null;
  t: TFunction;
  onRenewCert: (node: string) => void;
  onHardenSecurity: (node: string) => void;
}

export function GatewayView({
  gateway,
  busyKey,
  t,
  onRenewCert,
  onHardenSecurity,
}: GatewayViewProps) {
  const ingresses = gateway?.ingresses ?? [];
  const certs = gateway?.certs ?? [];
  const security = gateway?.security ?? [];

  const expiringSoon = certs.filter((c) => c.days_left < 7).length;
  const hardenedCount = security.filter((s) => s.hardened).length;

  return (
    <div className="space-y-3">
      {/* Top Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="ops-panel ops-panel-hover p-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span>{t('gateway.ingresses')}</span>
            <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-1.5 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {ingresses.length}
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Nginx Virtual Hosts
          </p>
        </div>

        <div className="ops-panel ops-panel-hover p-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span>{t('gateway.certs')}</span>
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {certs.length}
          </div>
          <p
            className={`mt-1 text-[11px] ${
              expiringSoon > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {expiringSoon > 0
              ? t('gateway.expiringSoon', { count: expiringSoon })
              : t('gateway.allCertsOk')}
          </p>
        </div>

        <div className="ops-panel ops-panel-hover p-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span>{t('gateway.hardenedNodes')}</span>
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <div className="mt-1.5 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {hardenedCount} / {security.length}
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            {t('gateway.ddosBaseline')}
          </p>
        </div>
      </div>

      {/* Ingress Routes Table */}
      <section className="ops-panel overflow-hidden">
        <div className="ops-panel-header">
          <div className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              {t('gateway.ingressTitle')}
            </h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="ops-table">
            <thead>
              <tr>
                <th>{t('gateway.colNode')}</th>
                <th>{t('gateway.colDomains')}</th>
                <th>{t('gateway.colPorts')}</th>
                <th>{t('gateway.colTarget')}</th>
                <th>{t('gateway.colConfig')}</th>
              </tr>
            </thead>
            <tbody>
              {ingresses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                    {t('gateway.noIngress')}
                  </td>
                </tr>
              ) : (
                ingresses.map((route, idx) => (
                  <tr key={`${route.node}-${route.config_file}-${idx}`}>
                    <td className="font-mono text-[var(--text-primary)]">{route.node}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {route.server_names.map((sn) => (
                          <span
                            key={sn}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]"
                          >
                            {route.https && <Lock className="h-2.5 w-2.5 text-emerald-400" />}
                            {sn}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="font-mono text-[var(--text-secondary)]">
                      {route.listen_ports.join(', ')}
                    </td>
                    <td className="font-mono text-[var(--text-secondary)]">
                      {route.target}
                    </td>
                    <td className="font-mono text-[var(--text-muted)]">
                      {route.config_file}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* TLS Certificates Table */}
      <section className="ops-panel overflow-hidden">
        <div className="ops-panel-header">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              {t('gateway.certsTitle')}
            </h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="ops-table">
            <thead>
              <tr>
                <th>{t('gateway.colNode')}</th>
                <th>{t('gateway.colSan')}</th>
                <th>{t('gateway.colIssuer')}</th>
                <th>{t('gateway.colExpiry')}</th>
                <th>{t('gateway.colDaysLeft')}</th>
                <th>{t('gateway.colAutoRenew')}</th>
                <th className="text-right">{t('gateway.colAction')}</th>
              </tr>
            </thead>
            <tbody>
              {certs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[var(--text-muted)]">
                    {t('gateway.noCerts')}
                  </td>
                </tr>
              ) : (
                certs.map((cert) => {
                  const busy = busyKey === `cert:${cert.node}`;
                  const badgeClass =
                    cert.days_left <= 2
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                      : cert.days_left < 7
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
                  return (
                    <tr key={`${cert.node}-${cert.path}`}>
                      <td className="font-mono text-[var(--text-primary)]">{cert.node}</td>
                      <td className="font-mono text-[var(--text-primary)]">{cert.san}</td>
                      <td className="text-[var(--text-secondary)]">{cert.issuer}</td>
                      <td className="font-mono text-[var(--text-secondary)]">
                        {cert.not_after}
                      </td>
                      <td>
                        <span className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeClass}`}>
                          {cert.days_left}d
                        </span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] ${
                            cert.auto_renew
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-500/20 text-zinc-400'
                          }`}
                        >
                          {cert.auto_renew ? t('gateway.renewEnabled') : t('gateway.renewDisabled')}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRenewCert(cert.node)}
                          className="themed-btn-ghost inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
                          {t('gateway.renewBtn')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Node Security & Anti-DDoS Table */}
      <section className="ops-panel overflow-hidden">
        <div className="ops-panel-header">
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-sky-400" />
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              {t('gateway.secTitle')}
            </h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="ops-table">
            <thead>
              <tr>
                <th>{t('gateway.colNode')}</th>
                <th>SYN Cookies</th>
                <th>SYN Backlog</th>
                <th>RP Filter</th>
                <th>{t('gateway.colFirewall')}</th>
                <th>{t('gateway.colRateLimit')}</th>
                <th>{t('gateway.colPosture')}</th>
                <th className="text-right">{t('gateway.colAction')}</th>
              </tr>
            </thead>
            <tbody>
              {security.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[var(--text-muted)]">
                    {t('gateway.noSecurity')}
                  </td>
                </tr>
              ) : (
                security.map((sec) => {
                  const busy = busyKey === `sec:${sec.node}`;
                  return (
                    <tr key={sec.node}>
                      <td className="font-mono text-[var(--text-primary)]">{sec.node}</td>
                      <td className="font-mono">
                        {sec.tcp_syncookies ? (
                          <span className="text-emerald-400">ON (1)</span>
                        ) : (
                          <span className="text-rose-400">OFF (0)</span>
                        )}
                      </td>
                      <td className="font-mono text-[var(--text-secondary)]">
                        {sec.tcp_max_syn_backlog}
                      </td>
                      <td className="font-mono text-[var(--text-secondary)]">
                        {sec.rp_filter}
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] ${
                            sec.firewall_active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {sec.firewall_active ? t('gateway.active') : t('gateway.inactive')}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] ${
                            sec.nginx_rate_limit
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-500/20 text-zinc-400'
                          }`}
                        >
                          {sec.nginx_rate_limit ? t('gateway.active') : t('gateway.inactive')}
                        </span>
                      </td>
                      <td>
                        {sec.hardened ? (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            {t('gateway.hardened')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            {t('gateway.unhardened')}
                          </span>
                        )}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onHardenSecurity(sec.node)}
                          className="themed-btn-ghost inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium disabled:opacity-50"
                        >
                          <Shield className="h-3 w-3" />
                          {t('gateway.hardenBtn')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
