import { AlertTriangle, CheckCircle2, Menu, RefreshCw } from 'lucide-react';
import { TFunction, TranslationKey } from '../i18n';
import { formatTimestamp } from '../utils/format';
import { ActiveTab } from './Sidebar';

export type RefreshIntervalSec = 5 | 15 | 0;

interface TopBarProps {
  t: TFunction;
  activeTab: ActiveTab;
  onlineNodes: number;
  totalNodes: number;
  abnormalPods: number;
  refreshInterval: RefreshIntervalSec;
  onChangeRefreshInterval: (sec: RefreshIntervalSec) => void;
  lastUpdatedAt: number;
  loading: boolean;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLE_KEYS: Record<ActiveTab, TranslationKey> = {
  overview: 'tab.overview',
  topology: 'tab.topology',
  nodes: 'tab.nodes',
  pods: 'tab.pods',
  gateway: 'tab.gateway',
  events: 'tab.events',
};

export function TopBar({
  t,
  activeTab,
  onlineNodes,
  totalNodes,
  abnormalPods,
  refreshInterval,
  onChangeRefreshInterval,
  lastUpdatedAt,
  loading,
  onRefresh,
  onOpenMobileMenu,
}: TopBarProps) {
  const allHealthy = totalNodes > 0 && onlineNodes === totalNodes && abnormalPods === 0;

  return (
    <header className="sticky top-0 z-30 flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-4">
      {/* Left: Mobile Menu + Current View + Cluster Health Pill */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>

        <h1 className="truncate text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
          {t(TAB_TITLE_KEYS[activeTab])}
        </h1>

        <div className="hidden sm:flex items-center gap-2 border-l border-[var(--border-subtle)] pl-3">
          {allHealthy ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 tabular-nums">
              <CheckCircle2 className="h-3 w-3" />
              {onlineNodes}/{totalNodes} Nodes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300 tabular-nums">
              <AlertTriangle className="h-3 w-3" />
              {onlineNodes}/{totalNodes} Nodes
              {abnormalPods > 0 ? ` · ${abnormalPods} Abnormal` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Right: Sync Timestamp + Interval + Refresh */}
      <div className="flex items-center gap-2">
        <span className="hidden md:inline-block font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {t('topbar.updatedAt')} {formatTimestamp(lastUpdatedAt)}
        </span>

        <select
          value={refreshInterval}
          onChange={(e) => onChangeRefreshInterval(Number(e.target.value) as RefreshIntervalSec)}
          aria-label="Refresh interval"
          className="themed-input h-7 px-2 text-[11px] text-[var(--text-secondary)]"
        >
          <option value={5}>{t('topbar.refresh5s')}</option>
          <option value={15}>{t('topbar.refresh15s')}</option>
          <option value={0}>{t('topbar.refreshManual')}</option>
        </select>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="themed-btn-ghost inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-medium disabled:opacity-50"
          title={t('common.refresh')}
        >
          <RefreshCw
            className={`h-3 w-3 ${loading ? 'animate-spin text-[var(--accent-primary)]' : ''}`}
          />
          <span className="hidden sm:inline">{t('common.refresh')}</span>
        </button>
      </div>
    </header>
  );
}
