'use client';

import React, { useMemo, useState } from 'react';
import { Delete, Search } from 'lucide-react';
import { LOGIN_ROLE_VI } from '@/lib/constants';
import { roleName } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { User } from '@/lib/types';
import { hashPin } from '@/lib/utils';
import { enablePush, pushKey, requestPushPermission } from '@/lib/push-client';
import { Modal } from './ui';

export function Login() {
  const { config, login, mode, toast } = useStore();
  const users = useMemo(() => (config.users || []).filter((u) => u.active !== false), [config.users]);
  const [sel, setSel] = useState<User | null>(null);
  const [pin, setPin] = useState('');
  const [q, setQ] = useState('');
  const [bld, setBld] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const lineBld = useMemo(() => {
    const m: Record<string, string> = {};
    for (const l of config.lines || []) m[l.id] = l.building || '';
    return m;
  }, [config.lines]);

  const blds = useMemo(
    () => [...new Set((config.lines || []).map((l) => l.building).filter((x): x is string => !!x))].sort(),
    [config.lines],
  );

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter((u) => {
      if (bld) {
        const ls = u.lines || ['*'];
        if (!ls.includes('*') && !ls.some((lid) => lineBld[lid] === bld)) return false;
      }
      if (!s) return true;
      return (
        u.name.toLowerCase().includes(s) ||
        (u.code || '').toLowerCase().includes(s) ||
        (LOGIN_ROLE_VI[u.role] || roleName(u.role)).toLowerCase().includes(s)
      );
    });
  }, [users, q, bld, lineBld]);

  const verify = async (candidate: string, target: User) => {
    if (!target.pinHash) {
      login(target);
      return;
    }
    setBusy(true);
    try {
      // Request permission during the final key tap, before losing user activation.
      const permission = mode === 'cloud' && config.coNotifications?.[target.id] !== false
        ? requestPushPermission() : false;
      const h = await hashPin(target.id, candidate);
      if (h === target.pinHash) {
        setErr('');
        if (await permission) {
          try {
            await enablePush(target.id, candidate);
            toast('Đã bật thông báo CO trên thiết bị này.', 'ok');
          } catch {
            toast('Chưa bật được thông báo CO. Kiểm tra quyền thông báo và kết nối mạng.', 'bad');
          }
        }
        login(target);
      } else {
        setErr('Sai mã PIN, vui lòng thử lại.');
        setPin('');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi kiểm tra PIN');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (d: string) => {
    if (!sel || busy || pin.length >= 4) return;
    const next = pin + d;
    setErr('');
    setPin(next);
    if (next.length === 4) void verify(next, sel);
  };

  const roleVi = (r: string) => LOGIN_ROLE_VI[r] || roleName(r);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div inert={!!sel} className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">SMED Changeover</div>
              <h1 className="text-3xl font-bold text-ink">Đăng nhập</h1>
            </div>
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-ink-2">
              {mode === 'cloud' ? 'Cloud' : 'Local'}
            </span>
          </div>

          {blds.length > 0 ? (
            <div className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
              <button
                type="button"
                onClick={() => setBld('')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${!bld ? 'bg-surface text-ink shadow-xs' : 'text-ink-2'}`}
              >
                Tất cả
              </button>
              {blds.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBld(b)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${bld === b ? 'bg-surface text-ink shadow-xs' : 'text-ink-2'}`}
                >
                  {b}
                </button>
              ))}
            </div>
          ) : null}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên, mã NV hoặc vai trò…"
              className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent"
            />
          </div>

          <div className="grid max-h-[52vh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filtered.map((u) => {
              const active = sel?.id === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSel(u);
                    setPin('');
                    setErr('');
                  }}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-accent bg-accent-soft/60'
                      : 'border-line bg-surface hover:border-ink-3 hover:bg-surface-2'
                  }`}
                >
                  <span className="text-sm font-semibold text-ink">{u.name}</span>
                  <span className="text-xs text-ink-2">{roleVi(u.role)}</span>
                </button>
              );
            })}
            {!filtered.length ? (
              <div className="col-span-full py-8 text-center text-sm text-ink-3">Không tìm thấy tài khoản.</div>
            ) : null}
          </div>
        </div>

      </div>
      {sel && (
        <Modal title="Nhập mã PIN" onClose={() => {
          if (busy) return;
          setSel(null);
          setPin('');
          setErr('');
        }}>
        <div className="flex flex-col items-center">
          <div className="mb-1 text-center text-sm font-semibold text-ink">{sel.name}</div>
          <div className="mb-4 text-center text-xs text-ink-2">{roleVi(sel.role)}</div>
          {mode === 'cloud' && pushKey && sel.pinHash && config.coNotifications?.[sel.id] !== false && (
            <p className="mb-3 text-center text-sm text-ink-2">Chọn “Cho phép” để nhận nhắc lịch CO khi đóng web.</p>
          )}

          <div className="mb-2 flex items-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full border-2 transition ${
                  i < pin.length ? 'border-accent bg-accent' : 'border-line bg-transparent'
                }`}
              />
            ))}
          </div>

          {/* Fixed-height error line prevents pinpad from jumping */}
          <div role="alert" className="mb-3 flex h-5 items-center text-xs font-semibold text-bad">
            {err}
          </div>

          <div className="grid w-full max-w-[240px] grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                autoFocus={d === '1'}
                type="button"
                disabled={!sel || busy}
                onClick={() => pushDigit(d)}
                className="h-13 rounded-lg border border-line bg-surface-2 font-mono text-xl font-bold text-ink transition hover:bg-surface-3 active:scale-95 disabled:opacity-40"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              disabled={!sel || busy}
              onClick={() => {
                setPin('');
                setErr('');
              }}
              className="h-13 rounded-lg border border-line bg-surface text-xs font-semibold text-ink-2 hover:bg-surface-2 disabled:opacity-40"
            >
              Xóa
            </button>
            <button
              type="button"
              disabled={!sel || busy}
              onClick={() => pushDigit('0')}
              className="h-13 rounded-lg border border-line bg-surface-2 font-mono text-xl font-bold text-ink transition hover:bg-surface-3 active:scale-95 disabled:opacity-40"
            >
              0
            </button>
            <button
              type="button"
              disabled={!sel || busy || !pin.length}
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="flex h-13 items-center justify-center rounded-lg border border-line bg-surface text-ink-2 hover:bg-surface-2 disabled:opacity-40"
              aria-label="Xóa một số"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>
        </Modal>
      )}
    </div>
  );
}
