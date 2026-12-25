import {
  Bell,
  Box,
  Languages,
  LayoutDashboard,
  LogOut,
  Network,
  RefreshCw,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { TFunction, TranslationKey } from '../i18n';
import { ThemeMode } from '../theme';
import { formatTimestamp } from '../utils/format';

export type ActiveTab = 'overview' | 'topology' | 'nodes' | 'pods' | 'gateway' | 'events';
export type RefreshIntervalSec = 5 | 15 | 0;

interface TopBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  t: TFunction;
  username: string;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  refreshInterval: RefreshIntervalSec;
  onChangeRefreshInterval: (sec: RefreshIntervalSec) => void;
  lastUpdatedAt: number;
  loading: boolean;
  onRefresh: () => void;
  onLogout: () => void;
}

const TABS: { id: ActiveTab; labelKey: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', labelKey: 'tab.overview', icon: LayoutDashboard },
  { id: 'topology', labelKey: 'tab.topology', icon: Share2 },
  { id: 'nodes', labelKey: 'tab.nodes', icon: Server },
  { id: 'pods', labelKey: 'tab.pods', icon: Box },
  { id: 'gateway', labelKey: 'tab.gateway', icon: ShieldCheck },
  { id: 'events', labelKey: 'tab.events', icon: Bell },
];

export function TopBar({
  theme,
  onToggleTheme,
  onToggleLocale,
  t,
  username,
  activeTab,
  onChangeTab,
  refreshInterval,
  onChangeRefreshInterval,
  lastUpdatedAt,
  loading,
  onRefresh,
  onLogout,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand + Tabs */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  mesh-lan
                </span>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  10.99.0.0/24
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Control Plane · {username}
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t(tab.labelKey)}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden md:inline-block font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {t('topbar.updatedAt')} {formatTimestamp(lastUpdatedAt)}
          </span>

          <select
            value={refreshInterval}
            onChange={(e) => onChangeRefreshInterval(Number(e.target.value) as RefreshIntervalSec)}
            aria-label="Refresh interval"
            className="themed-input rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
          >
            <option value={5}>{t('topbar.refresh5s')}</option>
            <option value={15}>{t('topbar.refresh15s')}</option>
            <option value={0}>{t('topbar.refreshManual')}</option>
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
            title={t('common.refresh')}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-[var(--accent-primary)]' : ''}`} />
            <span className="hidden sm:inline">{t('common.refresh')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLocale}
            className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
            title="Switch Language"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{t('lang.switch')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
            title="Switch Theme"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">
              {theme === 'aurora' ? t('theme.auroraShort') : t('theme.obsidianShort')}
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:border-rose-500/40 hover:text-rose-300"
            title={t('topbar.logout')}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('topbar.logout')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
