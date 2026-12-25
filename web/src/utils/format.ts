import { ThemeMode } from '../theme';

export function formatUptime(sec: number): string {
  if (!sec || sec < 0) return '-';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatBytesMb(mb: number): string {
  if (!mb || mb <= 0) return '-';
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} GiB`;
  }
  return `${Math.round(mb)} MB`;
}

export function formatTimestamp(tsMs: number): string {
  if (!tsMs) return '-';
  const date = new Date(tsMs);
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getRttColorClass(rttMs: number): string {
  if (rttMs <= 0) return 'text-slate-400 border-slate-700/60 bg-slate-900/50';
  if (rttMs < 30) return 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10';
  if (rttMs < 100) return 'text-amber-300 border-amber-500/30 bg-amber-500/10';
  return 'text-rose-300 border-rose-500/30 bg-rose-500/10';
}

export function getRttStrokeColor(rttMs: number): string {
  if (rttMs <= 0) return '#64748b';
  if (rttMs < 30) return '#34d399';
  if (rttMs < 100) return '#fbbf24';
  return '#fb7185';
}

export function roleBadgeClass(role: string, theme: ThemeMode): string {
  if (theme === 'aurora') {
    switch (role) {
      case 'master':
        return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
      case 'compute':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      case 'proxy':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
      case 'edge':
      case 'worker':
        return 'bg-violet-500/15 text-violet-300 border-violet-500/35';
      default:
        return 'bg-slate-500/15 text-slate-300 border-slate-500/35';
    }
  }

  switch (role) {
    case 'master':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35';
    case 'compute':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'proxy':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    default:
      return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Running':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'Pending':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'CrashLoopBackOff':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'Stopped':
      return 'bg-slate-700/35 text-slate-400 border-slate-600/40';
    default:
      return 'bg-slate-700/35 text-slate-300 border-slate-600/40';
  }
}

export function statusDotClass(status: string): string {
  switch (status) {
    case 'Running':
      return 'bg-emerald-400';
    case 'Pending':
      return 'bg-amber-400 animate-pulse';
    case 'CrashLoopBackOff':
      return 'bg-rose-400 animate-pulse';
    case 'Stopped':
      return 'bg-slate-500';
    default:
      return 'bg-slate-400';
  }
}
