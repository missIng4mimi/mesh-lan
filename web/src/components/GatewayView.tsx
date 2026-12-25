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
    <div className="space-y-6">
      {/* Top Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="themed-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t('gateway.ingresses')}
            </span>
            <Globe className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {ingresses.length}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Nginx Virtual Hosts
          </p>
        </div>

        <div className="themed-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t('gateway.certs')}
            </span>
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {certs.length}
          </div>
          <p
            className={`mt-1 text-xs ${
              expiringSoon > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {expiringSoon > 0
              ? t('gateway.expiringSoon', { count: expiringSoon })
              : t('gateway.allCertsOk')}
          </p>
        </div>

        <div className="themed-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {t('gateway.hardenedNodes')}
            </span>
            <ShieldCheck className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {hardenedCount} / {security.length}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {t('gateway.ddosBaseline')}
          </p>
        </div>
      </div>

      {/* Ingress Routes Table */}
      <section className="themed-card overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <Globe className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('gateway.ingressTitle')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colNode')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colDomains')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colPorts')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colTarget')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colConfig')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {ingresses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--text-muted)]">
                    {t('gateway.noIngress')}
                  </td>
                </tr>
              ) : (
                ingresses.map((route, idx) => (
                  <tr key={`${route.node}-${route.config_file}-${idx}`} className="hover:bg-[var(--bg-input)]/50">
                    <td className="px-4 py-2.5 font-mono text-[var(--text-primary)]">{route.node}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {route.server_names.map((sn) => (
                          <span
                            key={sn}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]"
                          >
                            {route.https && <Lock className="h-2.5 w-2.5 text-emerald-400" />}
                            {sn}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                      {route.listen_ports.join(', ')}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                      {route.target}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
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
      <section className="themed-card overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <Lock className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('gateway.certsTitle')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colNode')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colSan')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colIssuer')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colExpiry')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colDaysLeft')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colAutoRenew')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('gateway.colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {certs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[var(--text-muted)]">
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
                    <tr key={`${cert.node}-${cert.path}`} className="hover:bg-[var(--bg-input)]/50">
                      <td className="px-4 py-2.5 font-mono text-[var(--text-primary)]">{cert.node}</td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-primary)]">{cert.san}</td>
                      <td className="px-4 py-2.5 text-[var(--text-secondary)]">{cert.issuer}</td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                        {cert.not_after}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] ${badgeClass}`}>
                          {cert.days_left}d
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${
                            cert.auto_renew
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-500/20 text-zinc-400'
                          }`}
                        >
                          {cert.auto_renew ? t('gateway.renewEnabled') : t('gateway.renewDisabled')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRenewCert(cert.node)}
                          className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium disabled:opacity-50"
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
      <section className="themed-card overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <Shield className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('gateway.secTitle')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colNode')}</th>
                <th className="px-4 py-2.5 font-medium">SYN Cookies</th>
                <th className="px-4 py-2.5 font-medium">SYN Backlog</th>
                <th className="px-4 py-2.5 font-medium">RP Filter</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colFirewall')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colRateLimit')}</th>
                <th className="px-4 py-2.5 font-medium">{t('gateway.colPosture')}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t('gateway.colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {security.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[var(--text-muted)]">
                    {t('gateway.noSecurity')}
                  </td>
                </tr>
              ) : (
                security.map((sec) => {
                  const busy = busyKey === `sec:${sec.node}`;
                  return (
                    <tr key={sec.node} className="hover:bg-[var(--bg-input)]/50">
                      <td className="px-4 py-2.5 font-mono text-[var(--text-primary)]">{sec.node}</td>
                      <td className="px-4 py-2.5 font-mono">
                        {sec.tcp_syncookies ? (
                          <span className="text-emerald-400">ON (1)</span>
                        ) : (
                          <span className="text-rose-400">OFF (0)</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                        {sec.tcp_max_syn_backlog}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                        {sec.rp_filter}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${
                            sec.firewall_active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {sec.firewall_active ? t('gateway.active') : t('gateway.inactive')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${
                            sec.nginx_rate_limit
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-500/20 text-zinc-400'
                          }`}
                        >
                          {sec.nginx_rate_limit ? t('gateway.active') : t('gateway.inactive')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {sec.hardened ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            {t('gateway.hardened')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            {t('gateway.unhardened')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onHardenSecurity(sec.node)}
                          className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium disabled:opacity-50"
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
