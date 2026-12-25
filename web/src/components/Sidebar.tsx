import {
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  Languages,
  LayoutDashboard,
  LogOut,
  Network,
  Server,
  Share2,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { TFunction, TranslationKey } from '../i18n';
import { ThemeMode } from '../theme';

export type ActiveTab = 'overview' | 'topology' | 'nodes' | 'pods' | 'gateway' | 'events';

export interface SidebarCounts {
  onlineNodes: number;
  totalNodes: number;
  runningPods: number;
  totalPods: number;
  warningEvents: number;
  expiringCerts: number;
}

interface SidebarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  t: TFunction;
  username: string;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: SidebarCounts;
  onLogout: () => void;
}

const NAV_ITEMS: { id: ActiveTab; labelKey: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', labelKey: 'tab.overview', icon: LayoutDashboard },
  { id: 'topology', labelKey: 'tab.topology', icon: Share2 },
  { id: 'nodes', labelKey: 'tab.nodes', icon: Server },
  { id: 'pods', labelKey: 'tab.pods', icon: Box },
  { id: 'gateway', labelKey: 'tab.gateway', icon: ShieldCheck },
  { id: 'events', labelKey: 'tab.events', icon: Bell },
];

export function Sidebar({
  theme,
  onToggleTheme,
  onToggleLocale,
  t,
  username,
  activeTab,
  onChangeTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  counts,
  onLogout,
}: SidebarProps) {
  const renderBadge = (tab: ActiveTab) => {
    if (tab === 'nodes' && counts.totalNodes > 0) {
      const allOnline = counts.onlineNodes === counts.totalNodes;
      return (
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
            allOnline
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-rose-500/15 text-rose-400'
          }`}
        >
          {counts.onlineNodes}/{counts.totalNodes}
        </span>
      );
    }
    if (tab === 'pods' && counts.totalPods > 0) {
      return (
        <span className="rounded bg-[var(--bg-input)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
          {counts.runningPods}/{counts.totalPods}
        </span>
      );
    }
    if (tab === 'events' && counts.warningEvents > 0) {
      return (
        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-amber-300">
          {counts.warningEvents}
        </span>
      );
    }
    if (tab === 'gateway' && counts.expiringCerts > 0) {
      return (
        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-amber-300">
          {counts.expiringCerts}
        </span>
      );
    }
    return null;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-header)] border-r border-[var(--border-subtle)] select-none">
      {/* Brand header */}
      <div className="flex h-11 items-center justify-between border-b border-[var(--border-subtle)] px-3">
        <div className={`flex items-center gap-2 overflow-hidden ${collapsed ? 'justify-center w-full' : ''}`}>
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Network className="h-3.5 w-3.5" />
          </div>
          {!collapsed && (
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                mesh-lan
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1 py-0.5 font-mono text-[9px] leading-none text-emerald-400">
                10.99
              </span>
            </div>
          )}
        </div>

        {/* Desktop collapse toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-primary)]"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeTab(item.id);
                onCloseMobile();
              }}
              title={collapsed ? t(item.labelKey) : undefined}
              className={`group flex w-full items-center justify-between rounded px-2.5 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]'
                  : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-primary)]'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
              </span>
              {!collapsed && renderBadge(item.id)}
            </button>
          );
        })}
      </nav>

      {/* Bottom utilities */}
      <div className="border-t border-[var(--border-subtle)] p-2 space-y-1">
        {!collapsed && (
          <div className="flex items-center gap-2 rounded bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
            <User className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate font-mono">{username}</span>
          </div>
        )}

        <div className={`flex items-center gap-1 ${collapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={onToggleLocale}
            title="Switch Language"
            className="themed-btn-ghost flex flex-1 items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            {!collapsed && <span>{t('lang.switch')}</span>}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Switch Theme"
            className="themed-btn-ghost flex flex-1 items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            {!collapsed && (
              <span>{theme === 'aurora' ? t('theme.auroraShort') : t('theme.obsidianShort')}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title={t('topbar.logout')}
            className="themed-btn-ghost flex items-center justify-center py-1.5 px-2 text-[11px] text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-14' : 'w-52'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-56 max-w-[80vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
