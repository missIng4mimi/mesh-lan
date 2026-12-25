import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  RefreshCw,
  Search,
  WrapText,
  X,
} from 'lucide-react';
import { getPodLogs, PodInfo } from '../api';
import { TFunction } from '../i18n';

interface LogDrawerProps {
  pod: PodInfo | null;
  t: TFunction;
  onClose: () => void;
}

export function LogDrawer({ pod, t, onClose }: LogDrawerProps) {
  const [lineLimit, setLineLimit] = useState<number>(150);
  const [logText, setLogText] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [keyword, setKeyword] = useState<string>('');
  const [wrapLines, setWrapLines] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const fetchLogs = useCallback(
    async (target: PodInfo, lines: number) => {
      setLoading(true);
      try {
        const res = await getPodLogs(target.node, target.name, lines);
        setLogText(res.logs || '');
      } catch (err) {
        setLogText(
          t('logs.loadFailed', { err: err instanceof Error ? err.message : String(err) })
        );
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    if (!pod) return;
    setKeyword('');
    void fetchLogs(pod, lineLimit);
  }, [pod, lineLimit, fetchLogs]);

  useEffect(() => {
    if (!pod || !autoRefresh) return;
    const timer = window.setInterval(() => {
      void fetchLogs(pod, lineLimit);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [pod, autoRefresh, lineLimit, fetchLogs]);

  useEffect(() => {
    if (!pod) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pod, onClose]);

  const filteredLines = useMemo(() => {
    if (!logText) return [];
    const lines = logText.split('\n');
    const kw = keyword.trim().toLowerCase();
    if (!kw) return lines;
    return lines.filter((line) => line.toLowerCase().includes(kw));
  }, [logText, keyword]);

  if (!pod) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(filteredLines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const blob = new Blob([filteredLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pod.node}-${pod.name}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pod Logs"
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {pod.node} / {pod.name}
            </h3>
            <p className="font-mono text-xs text-[var(--text-muted)]">{pod.unit}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-primary)]"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-input)] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t('logs.searchPlaceholder')}
                className="themed-input rounded-lg py-1 pl-8 pr-3 text-xs placeholder:text-[var(--text-muted)]"
              />
            </div>

            <select
              value={lineLimit}
              onChange={(e) => setLineLimit(Number(e.target.value))}
              aria-label="Log line limit"
              className="themed-input rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)]"
            >
              <option value={50}>{t('logs.lines', { count: 50 })}</option>
              <option value={150}>{t('logs.lines', { count: 150 })}</option>
              <option value={300}>{t('logs.lines', { count: 300 })}</option>
              <option value={500}>{t('logs.lines', { count: 500 })}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="mr-1 inline-flex cursor-pointer select-none items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900"
              />
              {t('logs.follow')}
            </label>

            <button
              type="button"
              onClick={() => setWrapLines((v) => !v)}
              className={`themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs ${
                wrapLines ? 'border-[var(--accent-border)] text-[var(--accent-primary)]' : ''
              }`}
            >
              <WrapText className="h-3.5 w-3.5" />
              {t('logs.wrap')}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t('logs.copied') : t('logs.copy')}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              {t('logs.export')}
            </button>

            <button
              type="button"
              onClick={() => void fetchLogs(pod, lineLimit)}
              disabled={loading}
              className="themed-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </button>
          </div>
        </div>

        {/* Log Body */}
        <div className="flex-1 overflow-auto bg-[#050a14] p-4 font-mono text-xs leading-relaxed text-slate-300">
          {loading && !logText ? (
            <div className="py-8 text-center text-[var(--text-muted)]">{t('logs.loading')}</div>
          ) : filteredLines.length === 0 ? (
            <div className="py-8 text-center text-[var(--text-muted)]">
              {keyword ? t('logs.noMatch') : t('logs.empty')}
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredLines.map((line, idx) => (
                <div key={idx} className="flex gap-3 hover:bg-white/[0.03] px-1 rounded">
                  <span className="w-9 shrink-0 select-none text-right text-slate-600 tabular-nums">
                    {idx + 1}
                  </span>
                  <span
                    className={
                      wrapLines
                        ? 'whitespace-pre-wrap break-all text-slate-200'
                        : 'whitespace-pre text-slate-200'
                    }
                  >
                    {line}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
