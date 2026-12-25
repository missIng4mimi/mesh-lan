import React, { useEffect, useState } from 'react';
import { PlusCircle, X } from 'lucide-react';
import { NodeInfo, ServiceWorkloadSpec } from '../api';
import { TFunction } from '../i18n';

interface RegisterWorkloadModalProps {
  open: boolean;
  nodes: NodeInfo[];
  busy: boolean;
  t: TFunction;
  onClose: () => void;
  onSubmit: (node: string, spec: ServiceWorkloadSpec) => Promise<void>;
}

export function RegisterWorkloadModal({
  open,
  nodes,
  busy,
  t,
  onClose,
  onSubmit,
}: RegisterWorkloadModalProps) {
  const [node, setNode] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [unit, setUnit] = useState<string>('');
  const [namespace, setNamespace] = useState<string>('business');
  const [kind, setKind] = useState<string>('backend');
  const [labelsInput, setLabelsInput] = useState<string>('app=service');
  const [restartPolicy, setRestartPolicy] = useState<'Always' | 'OnFailure' | 'Never'>('Always');
  const [probeKind, setProbeKind] = useState<'none' | 'http' | 'tcp'>('none');
  const [probeTarget, setProbeTarget] = useState<string>('');

  useEffect(() => {
    if (open && !node && nodes.length > 0) {
      setNode(nodes[0].name);
    }
  }, [open, node, nodes]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!node || !name.trim() || !unit.trim()) return;

    const labels: Record<string, string> = {};
    labelsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((pair) => {
        const [k, v] = pair.split('=');
        if (k && v) {
          labels[k.trim()] = v.trim();
        }
      });

    const spec: ServiceWorkloadSpec = {
      name: name.trim(),
      unit: unit.trim(),
      namespace: namespace.trim() || 'default',
      kind: kind.trim() || 'backend',
      labels,
      restart_policy: restartPolicy,
      probe:
        probeKind !== 'none' && probeTarget.trim()
          ? {
              kind: probeKind,
              target: probeTarget.trim(),
              interval_sec: 15,
              timeout_ms: 2000,
            }
          : null,
    };

    await onSubmit(node, spec);
    setName('');
    setUnit('');
    setProbeTarget('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      onClick={() => {
        if (!busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('reg.title')}
    >
      <div
        className="glass-card w-full max-w-lg rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-[var(--accent-primary)]" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {t('reg.title')}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.targetNode')}</label>
              <select
                value={node}
                onChange={(e) => setNode(e.target.value)}
                required
                className="themed-input w-full rounded-lg px-2.5 py-2"
              >
                {nodes.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name} ({n.vip})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Namespace</label>
              <input
                type="text"
                value={namespace}
                onChange={(e) => setNamespace(e.target.value)}
                placeholder="business / web / bot"
                className="themed-input w-full rounded-lg px-2.5 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.podName')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder={t('reg.podPlaceholder')}
                className="themed-input w-full rounded-lg px-2.5 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Systemd Unit</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
                placeholder={t('reg.unitPlaceholder')}
                className="themed-input w-full rounded-lg px-2.5 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.kind')}</label>
              <input
                type="text"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                placeholder="backend / gateway / db"
                className="themed-input w-full rounded-lg px-2.5 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.restartPolicy')}</label>
              <select
                value={restartPolicy}
                onChange={(e) =>
                  setRestartPolicy(e.target.value as 'Always' | 'OnFailure' | 'Never')
                }
                className="themed-input w-full rounded-lg px-2.5 py-2"
              >
                <option value="Always">{t('reg.policyAlways')}</option>
                <option value="OnFailure">OnFailure</option>
                <option value="Never">{t('reg.policyNever')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.labels')}</label>
            <input
              type="text"
              value={labelsInput}
              onChange={(e) => setLabelsInput(e.target.value)}
              placeholder="app=my-api,tier=prod"
              className="themed-input w-full rounded-lg px-2.5 py-2 font-mono"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.probe')}</label>
              <select
                value={probeKind}
                onChange={(e) => setProbeKind(e.target.value as 'none' | 'http' | 'tcp')}
                className="themed-input w-full rounded-lg px-2.5 py-2"
              >
                <option value="none">{t('reg.probeNone')}</option>
                <option value="http">HTTP GET</option>
                <option value="tcp">TCP Connect</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-[var(--text-secondary)]">{t('reg.probeTarget')}</label>
              <input
                type="text"
                disabled={probeKind === 'none'}
                value={probeTarget}
                onChange={(e) => setProbeTarget(e.target.value)}
                placeholder={
                  probeKind === 'http'
                    ? 'http://127.0.0.1:8080/health'
                    : probeKind === 'tcp'
                      ? '127.0.0.1:5432'
                      : t('reg.probeDisabled')
                }
                className="themed-input w-full rounded-lg px-2.5 py-2 font-mono disabled:opacity-45"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="themed-btn-ghost rounded-lg px-4 py-2 font-medium"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || !name.trim() || !unit.trim()}
              className="themed-btn-primary rounded-lg px-4 py-2 font-medium disabled:opacity-50"
            >
              {busy ? t('reg.submitting') : t('reg.submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
