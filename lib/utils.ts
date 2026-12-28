export function isObj(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

export function clone<T>(x: T): T {
  if (x === undefined || x === null) return x;
  return JSON.parse(JSON.stringify(x)) as T;
}

export function deepMerge<T>(base: T, patch: Record<string, unknown>): T {
  if (!isObj(base) || !isObj(patch)) return clone(patch) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const k of Object.keys(patch)) {
    const pv = patch[k];
    out[k] = isObj(pv) && isObj(out[k]) ? deepMerge(out[k], pv) : clone(pv);
  }
  return out as T;
}

export function vals<T>(o?: Record<string, T> | null): T[] {
  if (!o) return [];
  return Object.values(o).filter((x): x is T => !!x && !(x as { deleted?: boolean }).deleted);
}

export function by<T>(key: keyof T) {
  return (a: T, b: T) => {
    const va = a[key] as unknown as number | string | undefined;
    const vb = b[key] as unknown as number | string | undefined;
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return va < vb ? -1 : va > vb ? 1 : 0;
  };
}

export const pad = (n: number) => String(n).padStart(2, '0');

export function uid(prefix = 'ID'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function fmtDT(t?: number | null): string {
  if (!t) return '—';
  const d = new Date(t);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDTs(t?: number | null): string {
  if (!t) return '—';
  const d = new Date(t);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function fmtD(t?: number | null): string {
  if (!t) return '—';
  const d = new Date(t);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function fmtTime(t?: number | null): string {
  if (!t) return '—';
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function fmtClock(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return '00:00';
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const mins = (ms?: number | null): number | null =>
  ms == null || Number.isNaN(ms) ? null : ms / 60000;

export function fmtMin(ms?: number | null): string {
  const m = mins(ms);
  return m == null ? '—' : (Math.round(m * 10) / 10).toFixed(1);
}

export function toLocalInput(t?: number | null): string {
  if (!t) return '';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(s?: string | null): number | undefined {
  if (!s) return undefined;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? undefined : t;
}

export function shiftWindowContains(t: number, start: string, end: string): boolean {
  const d = new Date(t);
  const cur = d.getHours() * 60 + d.getMinutes();
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s <= e ? cur >= s && cur < e : cur >= s || cur < e;
}

export async function hashPin(userId: string, pin: string): Promise<string> {
  const msg = `smed|${userId}|${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(msg);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `sha256:${hex}`;
  }
  throw new Error('Trình duyệt không hỗ trợ Web Crypto SHA-256 (cần HTTPS hoặc localhost).');
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
