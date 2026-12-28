'use client';

import React, { useEffect, useState } from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { STATUS, TASK_STATUS } from '@/lib/constants';
import type { GateItem } from '@/lib/domain';
import { roleName } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { Changeover, CoStatus, TaskStatus } from '@/lib/types';

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-line bg-surface p-4 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

const PILL_MAP: Record<string, string> = {
  'p-grey': 'bg-surface-2 text-ink-2',
  'p-blue': 'bg-info-soft text-info',
  'p-amber': 'bg-warn-soft text-warn',
  'p-red': 'bg-bad-soft text-bad',
  'p-violet': 'bg-purple-500/15 text-qa',
  'p-green': 'bg-ok-soft text-ok',
  'p-ink': 'bg-ink text-surface',
};

export function Pill({ status }: { status: CoStatus }) {
  const s = STATUS[status] || { l: status, c: 'p-grey' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL_MAP[s.c] || PILL_MAP['p-grey']}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {s.l}
    </span>
  );
}

export function TPill({ status }: { status: TaskStatus }) {
  const s = TASK_STATUS[status] || { l: status, c: 'p-grey' };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${PILL_MAP[s.c] || PILL_MAP['p-grey']}`}>
      {s.l}
    </span>
  );
}

export function TypeTag({ co }: { co: Changeover }) {
  if (co.coType !== 'unplanned') return null;
  return (
    <span className="inline-flex items-center rounded bg-bad-soft px-2 py-0.5 text-[11px] font-semibold text-bad">
      Đột xuất
    </span>
  );
}

export function DemoBadge({ on }: { on?: boolean }) {
  if (!on) return null;
  return (
    <span className="inline-flex items-center rounded border border-warn/40 bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn">
      DEMO
    </span>
  );
}

export function Field({
  label,
  req,
  err,
  hint,
  children,
  className = '',
}: {
  label: string;
  req?: boolean;
  err?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-xs font-semibold text-ink-2">
        {label}
        {req ? <span className="ml-0.5 text-bad">*</span> : null}
      </span>
      {children}
      {err ? <span className="text-xs font-medium text-bad">{err}</span> : null}
      {!err && hint ? <span className="text-[11.5px] text-ink-3">{hint}</span> : null}
    </label>
  );
}

export function Seg<T extends string>({
  value,
  onChange,
  options,
  className = '',
}: {
  value: T | undefined;
  onChange: (v: T) => void;
  options: { v: T; l: string }[];
  className?: string;
}) {
  return (
    <div className={`inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface-2 p-1 ${className}`}>
      {options.map((o) => {
        const active = value === o.v;
        return (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              active ? 'bg-surface text-ink shadow-xs' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {o.l}
          </button>
        );
      })}
    </div>
  );
}

export function Tabs({
  value,
  onChange,
  tabs,
}: {
  value: string;
  onChange: (v: string) => void;
  tabs: { v: string; l: string; n?: string | number | null }[];
}) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line pb-px">
      {tabs.map((t) => {
        const active = value === t.v;
        return (
          <button
            key={t.v}
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.v)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition ${
              active
                ? 'border-accent text-ink'
                : 'border-transparent text-ink-2 hover:text-ink'
            }`}
          >
            <span>{t.l}</span>
            {t.n != null ? (
              <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">
                {t.n}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface p-8 text-center">
      <div className="font-display text-xl font-semibold text-ink">{title}</div>
      {children ? <div className="mt-1 text-sm text-ink-2">{children}</div> : null}
    </div>
  );
}

export function Gate({ items }: { items: GateItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs">
      {items.map((g, i) => (
        <li key={i} className={`flex items-center gap-1.5 ${g.ok ? 'text-ok' : 'text-bad'}`}>
          <span>{g.ok ? '✓' : '✗'}</span>
          <span>{g.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function UserSel({
  value,
  onChange,
  role,
  lineId,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  role?: string;
  lineId?: string;
  id?: string;
}) {
  const { config } = useStore();
  const users = (config.users || []).filter((u) => {
    if (u.active === false) return false;
    if (role && u.role !== role) return false;
    if (lineId && !(u.lines || ['*']).includes('*') && !(u.lines || []).includes(lineId)) return false;
    return true;
  });
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent"
    >
      <option value="">— chọn —</option>
      {users.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name} · {roleName(u.role)}
        </option>
      ))}
    </select>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl ${
          wide ? 'max-w-4xl' : 'max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="text-xl font-semibold text-ink">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-ink-2 hover:bg-surface-2 hover:text-ink"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useStore();
  if (!toasts.length) return null;
  const icon = (tone: string) => {
    if (tone === 'ok') return <CheckCircle2 className="h-4 w-4 text-ok" />;
    if (tone === 'bad') return <AlertCircle className="h-4 w-4 text-bad" />;
    if (tone === 'warn') return <AlertTriangle className="h-4 w-4 text-warn" />;
    return <Info className="h-4 w-4 text-info" />;
  };
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm shadow-lg"
        >
          {icon(t.tone)}
          <span className="text-ink">{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

export function DialogHost() {
  const { pendingDialog, resolveDialog } = useStore();
  const [values, setValues] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!pendingDialog) return;
    const init: Record<string, string> = {};
    for (const f of pendingDialog.opts.fields || []) {
      init[f.k] = f.value || '';
    }
    setValues(init);
    setErr('');
  }, [pendingDialog]);

  if (!pendingDialog) return null;
  const { opts } = pendingDialog;

  const submit = () => {
    for (const f of opts.fields || []) {
      if (f.required && !String(values[f.k] || '').trim()) {
        setErr(`Vui lòng nhập: ${f.label}`);
        return;
      }
    }
    resolveDialog(values);
  };

  return (
    <Modal
      title={opts.title}
      onClose={() => resolveDialog(null)}
      footer={
        <>
          <button
            type="button"
            onClick={() => resolveDialog(null)}
            className="rounded-md border border-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:bg-surface-2"
          >
            {opts.cancelText || 'Hủy'}
          </button>
          <button
            type="button"
            onClick={submit}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${
              opts.danger ? 'bg-bad text-white' : 'bg-accent text-accent-ink'
            }`}
          >
            {opts.okText || 'Xác nhận'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {opts.body ? <p className="text-sm text-ink-2">{opts.body}</p> : null}
        {(opts.fields || []).map((f) => (
          <Field key={f.k} label={f.label} req={f.required}>
            {f.type === 'textarea' ? (
              <textarea
                rows={3}
                value={values[f.k] || ''}
                onChange={(e) => setValues({ ...values, [f.k]: e.target.value })}
                placeholder={f.placeholder}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
              />
            ) : f.type === 'select' ? (
              <select
                value={values[f.k] || ''}
                onChange={(e) => setValues({ ...values, [f.k]: e.target.value })}
                className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm outline-none focus:border-accent"
              >
                <option value="">— chọn —</option>
                {(f.options || []).map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.l}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type || 'text'}
                value={values[f.k] || ''}
                onChange={(e) => setValues({ ...values, [f.k]: e.target.value })}
                placeholder={f.placeholder}
                className="h-9 w-full rounded-md border border-line bg-surface px-3 text-sm outline-none focus:border-accent"
              />
            )}
          </Field>
        ))}
        {err ? <div className="text-xs font-semibold text-bad">{err}</div> : null}
      </div>
    </Modal>
  );
}

export const inputCls =
  'h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-accent disabled:opacity-60';
export const textareaCls =
  'w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent';
export const btnCls =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-semibold text-ink transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';
export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-ink transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
export const btnOkCls =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-ok px-3.5 py-2 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
export const btnBadCls =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-bad px-4 py-2 text-sm font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
