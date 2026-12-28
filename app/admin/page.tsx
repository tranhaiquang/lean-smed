'use client';

import React, { useEffect, useState } from 'react';
import { disablePush, enablePush, pushEnabled, pushKey, requestPushPermission } from '@/lib/push-client';
import { Download, Plus } from 'lucide-react';
import { CAT_VN, ROLES } from '@/lib/constants';
import { roleName } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { User } from '@/lib/types';
import { hashPin, uid } from '@/lib/utils';
import { Card, Field, Tabs, btnCls, btnPrimaryCls, inputCls } from '@/components/ui';

function NotificationSettings({ user }: { user: User }) {
  const s = useStore();
  const enabled = s.config.coNotifications?.[user.id] !== false;
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const supported = s.mode === 'cloud' && !!pushKey && !!user.pinHash;
  useEffect(() => {
    const check = () => void pushEnabled().then(setRegistered).catch(() => setRegistered(false));
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [enabled]);

  async function register() {
    setBusy(true);
    try {
      if (!await requestPushPermission()) {
        s.toast('Hãy cho phép thông báo trong trình duyệt. Trên iPhone, mở SMED từ Màn hình chính.', 'warn');
        return;
      }
      const result = await s.ask({ title: 'Nhận thông báo trên máy này', okText: 'Xác nhận',
        fields: [{ k: 'pin', label: 'PIN hiện tại', type: 'password', required: true }] });
      if (!result) return;
      await enablePush(user.id, result.pin);
      setRegistered(true);
    } catch {
      s.toast('Chưa đăng ký được thiết bị. Kiểm tra PIN và kết nối mạng.', 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    setBusy(true);
    try {
      await s.updateConfig({ coNotifications: { [user.id]: !enabled } });
      if (enabled) {
        setRegistered(false);
        await disablePush().catch(() => s.toast('Chưa hủy được đăng ký trên thiết bị.', 'warn'));
      }
      await s.logGlobal('notifications.co', user.id, { after: !enabled });
    } catch {
      await s.refresh();
      s.toast('Có lỗi khi lưu. Hãy kiểm tra lại cài đặt thông báo.', 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-5 border-b border-line pb-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" checked={enabled} disabled={busy} onChange={() => void toggle()}
          className="size-5 cursor-pointer accent-accent disabled:cursor-not-allowed" />
        Nhắc lịch CO của tôi
      </label>
      <p className="text-sm text-ink-2" role="status">
        {!enabled ? 'Đã tắt nhắc lịch trên tất cả thiết bị của tài khoản này.'
          : registered ? 'Đã bật nhắc lịch cả khi đóng web trên máy này.'
          : 'Bạn đang nhận nhắc lịch khi mở SMED.'}
      </p>
      {enabled && supported && registered === false && (
        <button className={`${btnCls} mt-2 min-h-11 cursor-pointer`} type="button" disabled={busy}
          onClick={() => void register()}>Nhận thông báo khi đóng web</button>
      )}
    </div>
  );
}

export default function AdminPage() {
  const s = useStore();
  const [tab, setTab] = useState('users');
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');

  const users = s.config.users || [];
  const lines = s.config.lines || [];
  const checklist = s.config.checklistTemplate || [];
  const activities = s.config.activityLibrary || [];

  const addUser = async () => {
    const r = await s.ask({
      title: 'Thêm người dùng',
      okText: 'Thêm',
      fields: [
        { k: 'name', label: 'Họ tên', required: true },
        { k: 'role', label: 'Vai trò', type: 'select', required: true, options: Object.entries(ROLES).map(([v, l]) => ({ v, l })) },
        { k: 'pin', label: 'PIN 4 số', required: true, placeholder: '1234' },
      ],
    });
    if (!r) return;
    if (!/^\d{4}$/.test(r.pin)) return s.toast('PIN phải gồm đúng 4 chữ số.', 'bad');
    const id = uid('U');
    const pinHash = await hashPin(id, r.pin);
    const next: User[] = [...users, { id, name: r.name, role: r.role, lines: ['*'], active: true, pinHash }];
    await s.updateConfig({ users: next });
    await s.logGlobal('user.create', id, { after: r.name });
    s.toast(`Đã thêm ${r.name}`, 'ok');
  };

  const backupJson = () => {
    const payload = { config: s.config, data: s.data, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SMED_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const changeMyPin = async () => {
    const u = s.user;
    if (!u) return;
    if (!/^\d{4}$/.test(newPin)) return s.toast('PIN mới phải gồm đúng 4 chữ số.', 'bad');
    if (u.pinHash) {
      const ch = await hashPin(u.id, curPin);
      if (ch !== u.pinHash) return s.toast('PIN hiện tại không đúng.', 'bad');
    }
    const nextHash = await hashPin(u.id, newPin);
    const nextUsers = users.map((x) => (x.id === u.id ? { ...x, pinHash: nextHash } : x));
    await s.updateConfig({ users: nextUsers });
    setCurPin('');
    setNewPin('');
    s.toast('Đã đổi PIN thành công.', 'ok');
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">Cài đặt</h1>

      {/* 6 tabs per pre-release cleanup */}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'users', l: 'Người dùng' },
          { v: 'lines', l: 'Nhà máy & chuyền' },
          { v: 'check', l: 'Checklist mẫu' },
          { v: 'acts', l: 'Thư viện hoạt động' },
          { v: 'backup', l: 'Sao lưu & dữ liệu' },
          { v: 'me', l: 'Tài khoản của tôi' },
        ]}
      />

      {tab === 'users' ? (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold">Người dùng ({users.length})</h3>
            {s.can('config.system') ? (
              <button type="button" className={`${btnPrimaryCls} !py-1.5 text-xs`} onClick={() => void addUser()}>
                <Plus className="h-3.5 w-3.5" />
                Thêm người dùng
              </button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-ink-3">
                <tr>
                  <th className="py-2 pr-3">Tên</th>
                  <th className="py-2 pr-3">Vai trò</th>
                  <th className="py-2 pr-3">Chuyền</th>
                  <th className="py-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-line/60">
                    <td className="py-2 pr-3 font-semibold">{u.name}</td>
                    <td className="py-2 pr-3">{roleName(u.role)}</td>
                    <td className="py-2 pr-3 font-mono">{(u.lines || ['*']).join(', ')}</td>
                    <td className="py-2">{u.active === false ? 'Khóa' : 'Hoạt động'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === 'lines' ? (
        <Card>
          <h3 className="mb-3 text-lg font-semibold">Chuyền sản xuất ({lines.length})</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lines.map((l) => (
              <div key={l.id} className="rounded-md border border-line bg-surface-2/40 p-3 text-xs">
                <div className="font-bold text-ink">{l.name}</div>
                <div className="text-ink-2">
                  {l.building || '—'} · Target mặc định {l.targetMin ?? '—'}′
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {tab === 'check' ? (
        <Card>
          <h3 className="mb-3 text-lg font-semibold">Checklist mẫu ({checklist.length})</h3>
          <div className="flex flex-col gap-2">
            {checklist.map((c, i) => (
              <div key={c.id || i} className="flex items-center justify-between rounded-md border border-line bg-surface-2/40 px-3 py-2 text-xs">
                <span className="font-medium text-ink">{c.desc}</span>
                <span className="text-ink-2">
                  {CAT_VN[c.cat] || c.cat} · {roleName(c.ownerRole)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {tab === 'acts' ? (
        <Card>
          <h3 className="mb-3 text-lg font-semibold">Thư viện hoạt động ({activities.length})</h3>
          <div className="flex flex-col gap-2">
            {activities.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-md border border-line bg-surface-2/40 px-3 py-2 text-xs">
                <span className="font-medium text-ink">{a.name}</span>
                <span className="text-ink-2">
                  {a.type} · Chuẩn {a.stdMin ?? '—'}′
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {tab === 'backup' ? (
        <Card>
          <h3 className="mb-2 text-lg font-semibold">Sao lưu & khôi phục</h3>
          <p className="mb-4 text-sm text-ink-2">Xuất toàn bộ cấu hình và dữ liệu hiện tại thành file JSON sao lưu.</p>
          <button type="button" className={btnCls} onClick={backupJson}>
            <Download className="h-4 w-4" />
            Tải bản sao lưu JSON
          </button>
        </Card>
      ) : null}

      {tab === 'me' ? (
        <Card className="max-w-md">
          {s.user && <NotificationSettings key={s.user.id} user={s.user} />}
          <h3 className="mb-3 text-lg font-semibold">Đổi mã PIN cá nhân</h3>
          <div className="flex flex-col gap-3">
            <Field label="PIN hiện tại">
              <input
                type="password"
                maxLength={4}
                className={inputCls}
                value={curPin}
                onChange={(e) => setCurPin(e.target.value)}
              />
            </Field>
            <Field label="PIN mới (4 chữ số)">
              <input
                type="password"
                maxLength={4}
                className={inputCls}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
              />
            </Field>
            <button type="button" className={btnPrimaryCls} onClick={() => void changeMyPin()}>
              Lưu PIN
            </button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
