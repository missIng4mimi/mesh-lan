import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Languages, Network, Sparkles } from 'lucide-react';
import { TFunction } from '../i18n';
import { ThemeMode } from '../theme';

interface LoginViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  t: TFunction;
  onLogin: (accessKey: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function LoginView({
  theme,
  onToggleTheme,
  onToggleLocale,
  t,
  onLogin,
  loading,
  error,
}: LoginViewProps) {
  const [accessKey, setAccessKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = accessKey.trim();
    if (!trimmed) return;
    await onLogin(trimmed);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
      {/* Top-right controls */}
      <div className="absolute right-5 top-5 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleLocale}
          className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
        >
          <Languages className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          {t('lang.switch')}
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="themed-btn-ghost inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          {theme === 'aurora' ? t('theme.aurora') : t('theme.obsidian')}
        </button>
      </div>

      <div className="glass-card w-full max-w-md rounded-2xl p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
            <Network className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                mesh-lan
              </h1>
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                Control Plane
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {t('login.subtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="access-key-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              {t('login.accessKey')}
            </label>
            <div className="relative">
              <input
                id="access-key-input"
                type={showKey ? 'text' : 'password'}
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                required
                autoFocus
                placeholder={t('login.placeholder')}
                className="themed-input w-full rounded-xl py-2.5 pl-3.5 pr-10 font-mono text-sm placeholder:text-[var(--text-muted)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Toggle key visibility"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !accessKey.trim()}
            className="themed-btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {loading ? t('login.submitting') : t('login.submit')}
          </button>
        </form>
      </div>
    </div>
  );
}
