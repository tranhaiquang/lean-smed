'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ROLES } from '@/lib/constants';
import { autoShiftId, effectiveRev, newCoId, roleName, transition, unplannedReasons } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { Changeover } from '@/lib/types';
import { fromLocalInput, toLocalInput, vals } from '@/lib/utils';
import { Card, Field, Seg, UserSel, btnCls, btnBadCls, btnPrimaryCls, inputCls, textareaCls } from './ui';

export function PlanForm({ co, onDone }: { co?: Changeover; onDone?: () => void }) {
  const s = useStore();
  const router = useRouter();
  const { config, data, can, inScope, user } = s;

  const lines = useMemo(
    () => (config.lines || []).filter((l) => l.status !== 'Inactive' && inScope(l.id)),
    [config.lines, inScope],
  );
  const models = useMemo(() => vals(data.models).filter((m) => m.status !== 'Inactive'), [data.models]);

  const [f, setF] = useState({
    coType: (co?.coType || 'planned') as 'planned' | 'unplanned',
    unpCode: co?.unplanned?.code || '',
    unpNote: co?.unplanned?.note || '',
    lineId: co?.lineId || lines[0]?.id || '',
    plannedStart: toLocalInput(co?.plannedStart || Date.now() + 3600000),
    modelA: co?.modelA || '',
    modelB: co?.modelB || '',
    reSetup: !!co?.reSetup,
    owner: co?.owner || user?.id || '',
    assigned: {
      leader: co?.assigned?.leader || '',
      ie: co?.assigned?.ie || '',
      tech: co?.assigned?.tech || '',
      qa: co?.assigned?.qa || '',
      material: co?.assigned?.material || '',
    } as Record<string, string>,
    notes: co?.notes || '',
    ov: !!co?.targetOverride,
    ovMin: co?.targetMin ? String(co.targetMin) : '',
    ovReason: co?.targetOverride?.reason || '',
  });
  const [busy, setBusy] = useState(false);

  const S = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const unp = f.coType === 'unplanned';

  const stdTarget = useMemo(() => {
    const std = (config.standards || []).find((x) => x.status === 'Approved') || config.standards?.[0];
    const line = (config.lines || []).find((l) => l.id === f.lineId);
    const pairKey = f.modelA && f.modelB ? `${f.modelA}->${f.modelB}` : '';
    return (pairKey && std?.pairs?.[pairKey]) || line?.targetMin || std?.defaultTargetMin || 60;
  }, [config.lines, config.standards, f.lineId, f.modelA, f.modelB]);

  const target = f.ov && Number(f.ovMin) > 0 ? Number(f.ovMin) : stdTarget;
  const sameErr = f.modelA && f.modelB && f.modelA === f.modelB && !f.reSetup ? 'Model B phải khác Model A (hoặc đánh dấu làm lại setup).' : '';

  const save = async (confirm: boolean) => {
    if (!f.lineId || !f.modelA || !f.modelB) {
      s.toast('Vui lòng chọn chuyền, Model A và Model B.', 'bad');
      return;
    }
    if (sameErr) {
      s.toast(sameErr, 'bad');
      return;
    }
    if (f.ov && !f.ovReason.trim() && user?.role !== 'admin') {
      s.toast('Ghi đè Target bắt buộc nhập lý do.', 'bad');
      return;
    }
    setBusy(true);
    try {
      const plannedStart = fromLocalInput(f.plannedStart) || Date.now();
      const id = co?.id || newCoId(s, f.lineId);
      const revA = effectiveRev(data.models[f.modelA]);
      const revB = effectiveRev(data.models[f.modelB]);
      const payload: Changeover = {
        ...(co || {}),
        id,
        lineId: f.lineId,
        shiftId: autoShiftId(s, plannedStart),
        coType: f.coType,
        unplanned: unp ? { code: f.unpCode, note: f.unpNote } : undefined,
        plannedStart,
        modelA: f.modelA,
        modelB: f.modelB,
        reSetup: f.reSetup,
        owner: f.owner,
        assigned: f.assigned,
        targetMin: target,
        targetOverride: f.ov ? { reason: f.ovReason, by: user?.id, at: Date.now() } : null,
        refs: {
          ...(co?.refs || {}),
          modelA: revA ? { id: f.modelA, rev: revA.rev, revKey: revA.key } : undefined,
          modelB: revB ? { id: f.modelB, rev: revB.rev, revKey: revB.key } : undefined,
        },
        notes: f.notes,
        status: co?.status || 'Draft',
        createdBy: co?.createdBy || user?.id,
        createdAt: co?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };

      await s.setDoc('changeovers', id, payload);
      await s.logGlobal(co ? 'co.edit' : 'co.create', id, { after: payload.status });

      if (confirm) {
        const okPlan = await transition(s, payload, 'Planned', { note: 'Xác nhận kế hoạch' });
        if (okPlan) {
          await transition(s, { ...payload, status: 'Planned' }, 'Preparing', { note: 'Tự động bắt đầu chuẩn bị' });
        }
      } else {
        s.toast(co ? `Đã lưu ${id}` : `Đã tạo nháp ${id}`, 'ok');
      }

      if (onDone) onDone();
      else router.push(`/co/${id}`);
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Lưu kế hoạch thất bại.', 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {!co ? (
        <div className="flex flex-col gap-2">
          <Link href="/changeovers" className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-ink-2 hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại
          </Link>
          <h1 className="text-3xl font-bold">{unp ? 'Tạo chuyển đổi đột xuất' : 'Tạo kế hoạch chuyển đổi'}</h1>
        </div>
      ) : null}

      <Card className={unp ? 'border-bad' : ''}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">Loại chuyển đổi</div>
            <div className="text-xs text-ink-2">
              {unp
                ? 'Tạo tại chuyền và bắt đầu chuẩn bị ngay. Chỉ bắt buộc Tổ trưởng.'
                : 'Lập trước, đủ phân công 5 vai trò, xác nhận kế hoạch.'}
            </div>
          </div>
          <Seg
            value={f.coType}
            onChange={(v) => S('coType', v)}
            options={[
              { v: 'planned', l: 'Có kế hoạch' },
              { v: 'unplanned', l: 'Đột xuất' },
            ]}
          />
        </div>
        {unp ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Lý do đột xuất" req>
              <select className={inputCls} value={f.unpCode} onChange={(e) => S('unpCode', e.target.value)}>
                <option value="">— chọn —</option>
                {unplannedReasons(s).map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} – {r.reason}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ghi chú lý do" req={f.unpCode === 'UNP06'}>
              <input className={inputCls} value={f.unpNote} onChange={(e) => S('unpNote', e.target.value)} />
            </Field>
          </div>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {/* No Site field per requirement — clean 2-column layout */}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Chuyền & thời gian</h3>
              <span className="text-xs text-ink-3">{co ? co.id : 'ID tự sinh khi lưu'}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Chuyền" req>
                <select id="pf-line" className={inputCls} value={f.lineId} onChange={(e) => S('lineId', e.target.value)}>
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                      {l.building ? ` · ${l.building}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={unp ? 'Thời điểm dừng chuyền' : 'Ngày/giờ dừng chuyền dự kiến'} req>
                <input
                  id="pf-start"
                  type="datetime-local"
                  className={inputCls}
                  value={f.plannedStart}
                  onChange={(e) => S('plannedStart', e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Model</h3>
              <Link href="/models" className="text-xs font-semibold text-info hover:underline">
                Thư viện Model →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Model A (đang chạy)" req>
                <select id="pf-a" className={inputCls} value={f.modelA} onChange={(e) => S('modelA', e.target.value)}>
                  <option value="">— chọn —</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} {m.name ? `· ${m.name}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Model B (chuyển sang)" req err={sameErr}>
                <select id="pf-b" className={inputCls} value={f.modelB} onChange={(e) => S('modelB', e.target.value)}>
                  <option value="">— chọn —</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} {m.name ? `· ${m.name}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs text-ink-2">
              <input type="checkbox" checked={f.reSetup} onChange={(e) => S('reSetup', e.target.checked)} />
              Làm lại setup cùng Model
            </label>
          </Card>

          <Card>
            <h3 className="mb-3 text-lg font-semibold">Phân công</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Phụ trách chuyển đổi" req>
                <UserSel value={f.owner} lineId={f.lineId} onChange={(v) => S('owner', v)} />
              </Field>
              {(['leader', 'ie', 'tech', 'qa', 'material'] as const).map((r) => (
                <Field key={r} label={ROLES[r] || roleName(r)} req={!unp || r === 'leader'}>
                  <UserSel
                    value={f.assigned[r] || ''}
                    role={r}
                    lineId={f.lineId}
                    onChange={(v) => S('assigned', { ...f.assigned, [r]: v })}
                  />
                </Field>
              ))}
            </div>
          </Card>

          <Card>
            <Field label="Ghi chú">
              <textarea rows={2} className={textareaCls} value={f.notes} onChange={(e) => S('notes', e.target.value)} />
            </Field>
          </Card>
        </div>

        {/* Right column: compact Target card + actions (no Điều kiện chuyển sang Planned card) */}
        <div className="flex flex-col gap-3">
          <Card className="!p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">
                Thời gian mục tiêu (Internal)
              </span>
              <div className="font-display text-2xl font-bold leading-none text-ink">
                {target ?? '—'}
                <span className="ml-1 text-xs font-normal text-ink-2">phút</span>
              </div>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-ink-2">
              <input
                type="checkbox"
                checked={f.ov}
                disabled={!can('target.override')}
                onChange={(e) => S('ov', e.target.checked)}
              />
              Ghi đè Target
            </label>
            {f.ov ? (
              <div className="mt-2 flex flex-col gap-2">
                <Field label="Target mới (phút)" req>
                  <input type="number" min={1} className={inputCls} value={f.ovMin} onChange={(e) => S('ovMin', e.target.value)} />
                </Field>
                <Field label="Lý do ghi đè" req>
                  <textarea rows={2} className={textareaCls} value={f.ovReason} onChange={(e) => S('ovReason', e.target.value)} />
                </Field>
              </div>
            ) : null}
          </Card>

          <button
            type="button"
            disabled={busy || !(unp ? can('co.unplanned') : can('co.plan'))}
            onClick={() => void save(true)}
            className={`${unp && !co ? btnBadCls : btnPrimaryCls} h-12 w-full text-base`}
          >
            {unp && !co ? 'Tạo & bắt đầu chuẩn bị ngay' : 'Lưu & xác nhận kế hoạch'}
          </button>
          <button type="button" disabled={busy} onClick={() => void save(false)} className={`${btnCls} w-full`}>
            {co ? 'Lưu thay đổi' : 'Lưu nháp'}
          </button>
        </div>
      </div>
    </div>
  );
}
