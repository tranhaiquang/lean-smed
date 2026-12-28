'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Play, Plus, Square } from 'lucide-react';
import { ACT_TYPES, CATEGORIES, CAT_VN, PHASES, QA_DECISIONS, ROLES, STATUS } from '@/lib/constants';
import {
  addCorrection,
  addTask,
  alertCfg,
  approveNA,
  cancelCo,
  canUpdateTask,
  coDeletable,
  coKpi,
  decideTrial,
  deleteCo,
  gateCheck,
  gateOk,
  isUnplanned,
  lineName,
  modelLabel,
  revOf,
  roleName,
  sendTrial,
  startActivity,
  stopActivity,
  transition,
  unplannedReasons,
  updateTask,
  userName,
} from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { Activity, Changeover, ChecklistTask, CoKpi, ModelQcPoint, QaDecision, Trial } from '@/lib/types';
import { by, fmtClock, fmtDT, fmtDTs, fmtMin, fmtTime, uid, vals } from '@/lib/utils';
import { PlanForm } from './PlanForm';
import {
  Card,
  DemoBadge,
  Empty,
  Field,
  Gate,
  Modal,
  Pill,
  Seg,
  TPill,
  Tabs,
  TypeTag,
  btnBadCls,
  btnCls,
  btnOkCls,
  btnPrimaryCls,
  inputCls,
  textareaCls,
} from './ui';

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function CoDetail({ id }: { id: string }) {
  const s = useStore();
  const router = useRouter();
  const now = useNow(1000);
  const co = s.coById(id);
  const [tab, setTab] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);

  if (!co) {
    return (
      <Empty title={`Không tìm thấy chuyển đổi ${id}`}>
        <Link href="/changeovers" className="text-info hover:underline">
          Về danh sách
        </Link>
      </Empty>
    );
  }
  if (!s.inScope(co.lineId)) {
    return <Empty title="Chuyển đổi ngoài phạm vi chuyền được phân quyền" />;
  }

  const defTab: Record<string, string> = {
    Draft: 'overview',
    Planned: 'prep',
    Preparing: 'prep',
    Ready: 'live',
    InChangeover: 'live',
    AwaitingQuality: 'qg',
    Rework: 'qg',
    Released: 'overview',
    StableRun: 'overview',
    Closed: 'overview',
    Cancelled: 'overview',
  };
  const t = tab || defTab[co.status] || 'overview';
  const k = coKpi(s, co, now);
  const ph = STATUS[co.status].ph;
  const tasks = vals(co.checklist);
  const tabs = [
    { v: 'overview', l: 'Tổng quan' },
    { v: 'prep', l: 'Chuẩn bị', n: `${tasks.filter((x) => x.status === 'Done').length}/${tasks.length}` },
    { v: 'live', l: 'Thực hiện' },
    { v: 'qg', l: 'Kiểm tra đôi đầu', n: vals(co.trials).length || null },
    { v: 'hist', l: 'Lịch sử & phê duyệt' },
  ];

  const doCancel = async () => {
    const r = await s.ask({
      title: `Hủy chuyển đổi ${co.id}`,
      danger: true,
      okText: 'Hủy chuyển đổi',
      fields: [{ k: 'reason', label: 'Lý do hủy', type: 'textarea', required: true }],
    });
    if (r) await cancelCo(s, co, r.reason || '');
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/changeovers" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-2 hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" />
          Danh sách
        </Link>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-ink-2">{co.id}</span>
              <Pill status={co.status} />
              <TypeTag co={co} />
              <DemoBadge on={co.isDemo} />
              {co.escalated ? (
                <span className="rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">
                  Cảnh báo vượt ngưỡng
                </span>
              ) : null}
              {co.hold ? (
                <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-xs font-semibold text-qa">
                  QA tạm giữ
                </span>
              ) : null}
            </div>
            <h1 className="text-3xl font-bold leading-tight text-ink">
              {modelLabel(s, co.modelA)} <span className="text-ink-3">→</span> {modelLabel(s, co.modelB)}
            </h1>
            <div className="text-xs text-ink-2">
              {lineName(s, co.lineId)} · Kế hoạch {fmtDT(co.plannedStart)} · Phụ trách {userName(s, co.owner)} · Target{' '}
              {co.targetMin ?? '—'} phút{co.targetOverride ? ' (ghi đè)' : ''}
            </div>
            {isUnplanned(co) ? (
              <div className="text-xs font-medium text-bad">
                Đột xuất: {unplannedReasons(s).find((r) => r.code === co.unplanned?.code)?.reason || co.unplanned?.code || '—'}
                {co.unplanned?.note ? ` – ${co.unplanned.note}` : ''}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {co.status === 'Draft' && (s.can('co.create') || s.can('co.plan')) ? (
              <button type="button" className={`${btnCls} text-xs`} onClick={() => setEdit(true)}>
                Sửa kế hoạch
              </button>
            ) : null}
            {!['Closed', 'Cancelled'].includes(co.status) && (s.canOn('co.cancel', co) || s.user?.role === 'admin') ? (
              <button type="button" className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-bad hover:bg-bad-soft" onClick={doCancel}>
                Hủy
              </button>
            ) : null}
            {coDeletable(s, co) ? (
              <button
                type="button"
                className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-bad hover:bg-bad-soft"
                onClick={() => void deleteCo(s, co, () => router.push('/changeovers'))}
              >
                Xóa
              </button>
            ) : null}
          </div>
        </div>

        {/* 3-phase stepper — Closed marks all 3 green ✓ */}
        <div className="mt-4 grid grid-cols-3 gap-1.5">
          {PHASES.map((p, i) => {
            const done = co.status !== 'Cancelled' && (co.status === 'Closed' || i < ph);
            const cur = co.status !== 'Cancelled' && co.status !== 'Closed' && i === ph;
            return (
              <div
                key={p}
                className={`flex flex-col rounded-md border px-3 py-2 text-xs transition ${
                  done
                    ? 'border-ok/40 bg-ok-soft text-ok'
                    : cur
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line bg-surface-2 text-ink-3'
                }`}
              >
                <span className="font-bold">{p}</span>
                <span className="text-[11px]">{done ? '✓' : cur ? STATUS[co.status].l : '\u00A0'}</span>
              </div>
            );
          })}
        </div>

        <NextAction co={co} k={k} tab={t} setTab={setTab} />
      </Card>

      <Tabs value={t} onChange={setTab} tabs={tabs} />

      {t === 'overview' ? <TabOverview co={co} k={k} /> : null}
      {t === 'prep' ? <TabPrep co={co} /> : null}
      {t === 'live' ? <TabLive co={co} k={k} now={now} /> : null}
      {t === 'qg' ? <TabQG co={co} onPass={() => setTab('overview')} /> : null}
      {t === 'hist' ? <TabHistory co={co} /> : null}

      {edit ? (
        <Modal wide title="Sửa kế hoạch" onClose={() => setEdit(false)}>
          <PlanForm co={co} onDone={() => setEdit(false)} />
        </Modal>
      ) : null}
    </div>
  );
}

function NextAction({
  co,
  k,
  tab,
  setTab,
}: {
  co: Changeover;
  k: CoKpi;
  tab: string;
  setTab: (t: string) => void;
}) {
  const s = useStore();
  const box = (
    title: string,
    gateTo: Changeover['status'] | null,
    btn: string | null,
    onClick: () => void,
    blink?: boolean,
  ) => {
    const g = gateTo ? gateCheck(s, co, gateTo) : [];
    const dis = g.length > 0 && !gateOk(g);
    return (
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4 border-t border-line pt-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">Bước tiếp theo</div>
          <div className="text-sm font-bold text-ink">{title}</div>
          {g.length ? (
            <div className="mt-1.5">
              <Gate items={g} />
            </div>
          ) : null}
        </div>
        {btn ? (
          <button
            type="button"
            disabled={dis}
            onClick={onClick}
            className={`${btnPrimaryCls} min-h-[46px] px-5 text-base ${blink && !dis ? 'blink blink-accent' : ''}`}
          >
            {btn}
          </button>
        ) : null}
      </div>
    );
  };

  switch (co.status) {
    case 'Draft':
      return box('Hoàn thiện thông tin bắt buộc và xác nhận kế hoạch', 'Planned', 'Xác nhận kế hoạch', async () => {
        if (await transition(s, co, 'Planned')) {
          await transition(s, { ...co, status: 'Planned' }, 'Preparing');
        }
      });
    case 'Planned':
    case 'Preparing': {
      const ts = vals(co.checklist);
      const done = ts.length > 0 && ts.every((x) => x.status === 'Done' || (x.status === 'NA' && x.naApprovedBy));
      return done
        ? box(
            'Đã hoàn tất checklist – bấm dừng chuyền để bắt đầu thực hiện',
            'Ready',
            'DỪNG CHUYỀN · BẮT ĐẦU',
            async () => {
              if (await transition(s, co, 'InChangeover')) setTab('live');
            },
            true,
          )
        : box('Hoàn tất hạng mục quan trọng, rồi Tổ trưởng xác nhận sẵn sàng', 'Ready', 'Sẵn sàng dừng chuyền', () => {
            void transition(s, co, 'Ready');
          });
    }
    case 'Ready':
      return box(
        'Dừng chuyền Model A – thời điểm này là mốc bắt đầu tính giờ Internal',
        'InChangeover',
        'DỪNG CHUYỀN · BẮT ĐẦU',
        async () => {
          if (await transition(s, co, 'InChangeover')) setTab('live');
        },
        true,
      );
    case 'InChangeover': {
      const acts = vals(co.activities);
      const allDone = acts.length > 0 && acts.every((a) => !!a.endAt);
      return box(
        `Đang chuyển đổi · ${fmtClock(k.internalMs)} / ${co.targetMin} phút. Hoàn tất setup → gửi mẫu thử cho QA`,
        null,
        `Gửi mẫu thử lần ${vals(co.trials).length + 1}`,
        () => {
          void sendTrial(s, co).then((ok) => {
            if (ok) setTab('qg');
          });
        },
        allDone,
      );
    }
    case 'AwaitingQuality': {
      const tr = vals(co.trials).sort(by('seq')).pop();
      if (tr && tr.decision === 'Pass') {
        return box('QA đã Pass – cho chạy sản xuất và đóng chuyển đổi', 'Closed', 'Cho chạy & đóng', async () => {
          if (await transition(s, co, 'Closed')) setTab('overview');
        });
      }
      return box(
        `Chờ QA quyết định mẫu thử lần ${tr?.seq || 1} · đã chờ ${tr ? fmtClock(Date.now() - tr.sentAt) : ''}`,
        null,
        s.can('qa.decide') && tab !== 'qg' ? 'Mở Kiểm tra đôi đầu' : null,
        () => setTab('qg'),
      );
    }
    case 'Rework':
      return box(
        'Mẫu chưa đạt – ghi hành động sửa và gửi thử lại (lịch sử lỗi được giữ nguyên)',
        null,
        'Gửi mẫu thử lại',
        () => {
          void sendTrial(s, co).then((ok) => {
            if (ok) setTab('qg');
          });
        },
      );
    case 'Released':
    case 'StableRun':
      return box('Đã cho chạy sản xuất – xác nhận đóng chuyển đổi', 'Closed', 'Đóng chuyển đổi', async () => {
        if (await transition(s, co, 'Closed')) setTab('overview');
      });
    case 'Closed':
      return (
        <div className="mt-4 rounded-md bg-ok-soft px-3.5 py-2.5 text-sm font-medium text-ok">
          Đã đóng {fmtDT(co.events?.closedAt)} bởi {userName(s, co.review?.closedBy)}.
          {co.review?.editedAfterClose ? ' Có chỉnh sửa thời gian sau khi đóng (xem lịch sử).' : ''}
        </div>
      );
    case 'Cancelled':
      return (
        <div className="mt-4 rounded-md bg-surface-2 px-3.5 py-2.5 text-sm text-ink-2">
          Đã hủy {fmtDT(co.cancel?.at)} bởi {userName(s, co.cancel?.by)}
          {co.cancel?.reason ? ` · Lý do: ${co.cancel.reason}` : ''}
        </div>
      );
  }
}

function TabOverview({ co, k }: { co: Changeover; k: CoKpi }) {
  const s = useStore();
  const ev = co.events || {};
  const evs: [number | undefined, string][] = [
    [ev.plannedAt, 'Kế hoạch xác nhận'],
    [ev.prepStartAt, 'Bắt đầu chuẩn bị'],
    [ev.readyAt, 'Sẵn sàng đổi'],
    [ev.lineStopAt, 'Dừng chuyền (mốc bắt đầu)'],
    [ev.firstTrialAt, 'Gửi mẫu thử đầu'],
    [ev.firstPairApprovedAt, 'Đôi đầu tiên được QA duyệt'],
    [ev.releasedAt, 'Cho chạy sản xuất'],
    [ev.closedAt, 'Đóng chuyển đổi'],
    [ev.cancelledAt, 'Hủy'],
  ].filter(([ts]) => !!ts) as [number, string][];

  const items = [
    ['Thời gian chuyển đổi (Internal)', fmtMin(k.internalMs), 'phút', k.running ? 'đang chạy' : k.end ? 'đã kết thúc' : ''],
    ['Target', co.targetMin ?? '—', 'phút', k.varianceMs != null ? `chênh ${k.varianceMs > 0 ? '+' : ''}${fmtMin(k.varianceMs)}′` : ''],
    ['Chuẩn bị trước dừng', k.prepPct != null ? Math.round(k.prepPct) : '—', '%', `quan trọng ${k.prepCritPct != null ? Math.round(k.prepCritPct) : '—'}%`],
    ['Đôi đầu tiên', k.firstPass == null ? '—' : k.firstPass ? 'Pass' : 'Fail', '', `${k.trialsCount} lần thử`],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map(([l, v, u, d]) => (
          <div key={String(l)} className="rounded-lg border border-line bg-surface p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">{l}</div>
            <div className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
              {v}
              <span className="ml-1 text-xs font-normal text-ink-2">{u}</span>
            </div>
            <div className="text-[11.5px] text-ink-3">{d}</div>
          </div>
        ))}
      </div>

      <Card>
        <h3 className="mb-3 text-lg font-semibold">Mốc thời gian</h3>
        {evs.length ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            {evs.map(([ts, l]) => (
              <div key={l}>
                <dt className="text-xs text-ink-3">{l}</dt>
                <dd className="font-mono text-xs font-semibold text-ink">{fmtDTs(ts)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="text-sm text-ink-3">Chưa có mốc nào.</div>
        )}
        <div className="my-3 border-t border-line" />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-3">Phiên bản Model A</dt>
            <dd>{co.refs?.modelA?.rev || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-3">Phiên bản Model B</dt>
            <dd>{co.refs?.modelB?.rev || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-3">SOP</dt>
            <dd>{co.refs?.sop ? `${co.refs.sop.id} (rev ${co.refs.sop.rev})` : '—'}</dd>
          </div>
          <div className="col-span-full">
            <dt className="text-xs text-ink-3">Ghi chú</dt>
            <dd>{co.notes || '—'}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}

function TabPrep({ co }: { co: Changeover }) {
  const s = useStore();
  const tasks = vals(co.checklist).sort(by('order'));
  const [mine, setMine] = useState(false);
  const list = mine ? tasks.filter((t) => t.ownerUser === s.user?.id || t.ownerRole === s.user?.role) : tasks;

  const add = async () => {
    const r = await s.ask({
      title: 'Thêm hạng mục chuẩn bị',
      okText: 'Thêm',
      fields: [
        { k: 'desc', label: 'Mô tả điều kiện hoàn thành', required: true },
        { k: 'cat', label: 'Nhóm', type: 'select', required: true, options: CATEGORIES.map((c) => ({ v: c, l: CAT_VN[c] })) },
        {
          k: 'type',
          label: 'Loại',
          type: 'select',
          required: true,
          options: [
            { v: 'External', l: 'External' },
            { v: 'Internal', l: 'Internal' },
            { v: 'Verification', l: 'Kiểm tra' },
          ],
        },
        { k: 'ownerRole', label: 'Vai trò chịu trách nhiệm', type: 'select', required: true, options: Object.entries(ROLES).map(([v, l]) => ({ v, l })) },
        { k: 'critical', label: 'Quan trọng?', type: 'select', options: [{ v: '1', l: 'Có' }, { v: '', l: 'Không' }] },
        { k: 'acceptance', label: 'Tiêu chí chấp nhận' },
      ],
    });
    if (r) await addTask(s, co, { desc: r.desc, cat: r.cat, type: r.type, ownerRole: r.ownerRole, critical: !!r.critical, acceptance: r.acceptance });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
            Chỉ việc của tôi
          </label>
          <span className="text-xs text-ink-3">
            {tasks.filter((t) => t.status === 'Done').length}/{tasks.length} hoàn thành
          </span>
        </div>
        {s.canOn('checklist.edit', co) && !['Closed', 'Cancelled'].includes(co.status) ? (
          <button type="button" className={`${btnCls} text-xs`} onClick={add}>
            <Plus className="h-3.5 w-3.5" />
            Thêm hạng mục
          </button>
        ) : null}
      </div>

      {list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
          {list.map((t) => (
            <TaskCard key={t.id} co={co} t={t} />
          ))}
        </div>
      ) : (
        <Empty title="Không có hạng mục" />
      )}
    </div>
  );
}

function TaskCard({ co, t }: { co: Changeover; t: ChecklistTask }) {
  const s = useStore();
  const ok = canUpdateTask(s, co, t);
  const done = t.status === 'Done';
  const overdue = !!t.dueAt && t.dueAt < Date.now() && !['Done', 'NA'].includes(t.status);

  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border bg-surface p-3 ${
        t.status === 'Blocked' ? 'border-bad' : overdue ? 'border-warn' : 'border-line'
      } ${done ? 'opacity-75' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <b className="flex-1 text-[13.5px] leading-snug text-ink">{t.desc}</b>
        <span className="shrink-0 text-[11px] text-ink-3">{CAT_VN[t.cat] || ''}</span>
      </div>
      <div className="mt-auto text-[11.5px] text-ink-2">
        {roleName(t.ownerRole)}
        {t.ownerUser ? ` · ${userName(s, t.ownerUser)}` : ''}
        {t.acceptance ? ` · ${t.acceptance}` : ''}
      </div>
      {t.status === 'Blocked' ? (
        <div className="rounded bg-bad-soft px-2 py-1 text-[11px] text-bad">Bị chặn: {t.blockReason}</div>
      ) : null}
      {t.status === 'NA' ? (
        <div className="rounded bg-surface-2 px-2 py-1 text-[11px] text-ink-2">
          N/A: {t.naReason}{' '}
          {t.naApprovedBy ? (
            `· duyệt bởi ${userName(s, t.naApprovedBy)}`
          ) : s.can('na.approve') ? (
            <button type="button" className="ml-1 font-semibold text-ok underline" onClick={() => void approveNA(s, co, t)}>
              Duyệt N/A
            </button>
          ) : (
            <b>(chờ duyệt)</b>
          )}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        {done ? (
          <>
            <span className="text-xs font-semibold text-ok">
              ✓ Hoàn thành{t.completedAt ? ` · ${fmtTime(t.completedAt)}` : ''}
            </span>
            {ok ? (
              <button
                type="button"
                className="text-xs font-semibold text-ink-2 hover:text-ink"
                onClick={() => void updateTask(s, co, t, { status: 'InProgress' })}
              >
                Mở lại
              </button>
            ) : null}
          </>
        ) : ok ? (
          <button
            type="button"
            className={`${btnOkCls} min-h-[42px] w-full`}
            onClick={() => void updateTask(s, co, t, { status: 'Done' })}
          >
            <Check className="h-4 w-4" />
            Hoàn thành
          </button>
        ) : (
          <TPill status={t.status} />
        )}
      </div>
    </div>
  );
}

function TabLive({ co, k, now }: { co: Changeover; k: CoKpi; now: number }) {
  const s = useStore();
  const ok = s.canOn('co.execute', co);
  const acts = vals(co.activities).sort(by('startAt'));
  const running = acts.filter((a) => !a.endAt);
  const pre = ['Planned', 'Preparing', 'Ready'].includes(co.status);
  const inExec = ['InChangeover', 'AwaitingQuality', 'Rework'].includes(co.status);
  const sop = co.refs?.sop ? s.data.sops[co.refs.sop.id] : null;
  const sopRev = sop && co.refs?.sop?.revKey ? sop.revisions?.[co.refs.sop.revKey] : null;
  const lib = (
    sopRev?.steps?.length
      ? sopRev.steps.map((st, i) => ({ id: `SOP${i + 1}`, name: st.text, type: st.type || 'Internal', stdMin: st.stdMin ?? null }))
      : s.config.activityLibrary || []
  ).filter((a) => (pre ? a.type === 'External' : true));

  const pct = k.targetMs ? (k.internalMs / k.targetMs) * 100 : null;
  const ac = alertCfg(s, co.lineId);
  const tone = pct == null ? '' : pct >= (ac.overTargetPct || 100) ? 'text-bad' : pct >= (ac.warnTargetPct || 80) ? 'text-warn' : 'text-ok';
  const runningOf = (l: { id: string; name: string }) => running.find((a) => a.startAt && (a.libId === l.id || (!a.libId && a.name === l.name)));

  return (
    <div className="flex flex-col gap-4">
      {co.status === 'Ready' ? (
        <Card className="p-7 text-center">
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">Mốc bắt đầu</div>
          <h2 className="my-2 text-2xl font-bold">Dừng sản xuất Model {modelLabel(s, co.modelA)} để chuyển đổi</h2>
          <button
            type="button"
            disabled={!ok}
            onClick={() => void transition(s, co, 'InChangeover')}
            className={`${btnBadCls} mt-2 min-h-[76px] px-10 text-xl ${ok ? 'blink blink-bad' : ''}`}
          >
            <Square className="h-5 w-5" />
            DỪNG CHUYỀN · BẮT ĐẦU
          </button>
        </Card>
      ) : null}

      {inExec || co.events?.lineStopAt ? (
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-3">
                Thời gian chuyển đổi (Internal) {k.running ? <span className="pulse-dot" /> : null}
              </div>
              <div className={`font-mono text-4xl font-bold tabular-nums md:text-5xl ${tone}`}>{fmtClock(k.internalMs)}</div>
              <div className="text-xs text-ink-2">
                Target {co.targetMin} phút
                {k.varianceMs != null ? ` · ${k.varianceMs > 0 ? 'vượt ' : 'còn '}${fmtClock(Math.abs(k.varianceMs))}` : ''} · bắt đầu{' '}
                {fmtTime(co.events?.lineStopAt)}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md bg-surface-2 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-ink-3">Dừng máy</div>
                <div className="font-mono text-base font-bold">{fmtMin(k.downtimeMs)}′</div>
              </div>
              <div className="rounded-md bg-surface-2 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-ink-3">Giờ công</div>
                <div className="font-mono text-base font-bold">{fmtMin(k.laborMs)}′</div>
              </div>
              <div className="rounded-md bg-surface-2 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-ink-3">Chờ</div>
                <div className="font-mono text-base font-bold text-warn">{fmtMin(k.waitingMs)}′</div>
              </div>
            </div>
          </div>
          {pct != null ? (
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className={`h-full transition-all ${pct >= 100 ? 'bg-bad' : pct >= 80 ? 'bg-warn' : 'bg-ok'}`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          ) : null}
        </Card>
      ) : null}

      {(inExec || pre) && ok ? (
        <Card>
          <h3 className="mb-3 text-lg font-semibold">
            {pre ? 'Hoạt động External (trước khi dừng chuyền)' : 'Hoạt động Internal theo tuần tự · Hoàn thành để tự bắt đầu bước kế tiếp'}
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
            {lib.map((l, i) => {
              const r = runningOf(l);
              const doneActs = acts.filter((a) => a.endAt && (a.libId === l.id || (!a.libId && a.name === l.name)));
              const doneN = doneActs.length;
              const doneMs = doneActs.reduce((sum, a) => sum + Math.max(0, (a.endAt || 0) - a.startAt), 0);
              const isDone = !r && doneN > 0;
              return (
                <div
                  key={l.id}
                  aria-disabled={isDone ? 'true' : undefined}
                  className={`flex flex-col gap-2 rounded-lg border bg-surface p-3 ${
                    r
                      ? 'blink border-int bg-int/5'
                      : isDone
                        ? 'pointer-events-none border-line opacity-65'
                        : 'border-line'
                  }`}
                >
                  <b className="flex-1 text-[13.5px] leading-snug text-ink">{pre ? l.name : `${i + 1}. ${l.name}`}</b>
                  <div className="mt-auto flex items-center justify-between text-[11.5px] text-ink-2">
                    <span className="font-semibold">{ACT_TYPES[l.type]?.l || l.type}</span>
                    <span>
                      Chuẩn {l.stdMin ?? '—'}′{doneN ? ` · ✓ ${doneN}` : ''}
                    </span>
                  </div>
                  {r ? (
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-xl font-bold ${
                          r.stdMin && now - r.startAt > r.stdMin * 60000 ? 'text-bad' : 'text-ink'
                        }`}
                      >
                        {fmtClock(now - r.startAt)}
                      </span>
                      <button type="button" className={btnOkCls} onClick={() => void stopActivity(s, co, r)}>
                        <Check className="h-4 w-4" />
                        Hoàn thành
                      </button>
                    </div>
                  ) : isDone ? (
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xl font-bold text-ok">{fmtClock(doneMs)}</span>
                      <span className="text-xs font-semibold text-ok">✓ Hoàn thành</span>
                    </div>
                  ) : pre ? (
                    <button
                      type="button"
                      className={`${btnOkCls} min-h-[44px] w-full`}
                      onClick={() => void startActivity(s, co, { libId: l.id, name: l.name, type: l.type, stdMin: l.stdMin })}
                    >
                      <Play className="h-4 w-4" />
                      Bắt đầu
                    </button>
                  ) : (
                    <button type="button" disabled className="min-h-[44px] w-full cursor-not-allowed rounded-md border border-line bg-surface-2 text-xs font-semibold text-ink-2">
                      Chờ bước trước
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function TabQG({ co, onPass }: { co: Changeover; onPass: () => void }) {
  const s = useStore();
  const trials = vals(co.trials).sort(by('seq'));
  const cur = trials.find((t) => !t.decision);
  const last = trials[trials.length - 1];
  const rev = revOf(s, co.refs?.modelB?.id, co.refs?.modelB?.revKey);
  const qc = rev?.qcPoints || [];
  const [corr, setCorr] = useState('');

  return (
    <div className="flex flex-col gap-4">
      {co.escalated ? (
        <div className="rounded-lg bg-bad-soft px-4 py-2.5 text-sm text-bad">
          <b>Cảnh báo vượt ngưỡng:</b> {co.escalated.reason} ({fmtDT(co.escalated.at)})
        </div>
      ) : null}
      {!trials.length ? (
        <Empty title="Chưa gửi mẫu thử">Sau khi hoàn tất setup, Tổ trưởng bấm &quot;Gửi mẫu thử&quot; ở tab Thực hiện.</Empty>
      ) : null}
      {cur ? <TrialForm co={co} tr={cur} qc={qc} onPass={onPass} /> : null}
      {co.status === 'Rework' && last ? (
        <Card>
          <h3 className="mb-2 text-lg font-semibold">Hành động sửa – lần thử {last.seq}</h3>
          <div className="mb-3 flex flex-col gap-1">
            {vals(last.corrections).sort(by('at')).map((c) => (
              <div key={c.id} className="text-xs text-ink-2">
                <b className="text-ink">{userName(s, c.by)}</b> {fmtTime(c.at)} · {c.action}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputCls} flex-1`}
              placeholder="Ghi hành động sửa…"
              value={corr}
              onChange={(e) => setCorr(e.target.value)}
            />
            <button
              type="button"
              className={btnCls}
              onClick={async () => {
                if (corr.trim()) {
                  await addCorrection(s, co, last, corr.trim());
                  setCorr('');
                }
              }}
            >
              Ghi hành động
            </button>
            <button
              type="button"
              disabled={!s.canOn('co.execute', co)}
              className={btnPrimaryCls}
              onClick={() => void sendTrial(s, co)}
            >
              Gửi mẫu thử lại
            </button>
          </div>
        </Card>
      ) : null}

      {trials
        .slice()
        .reverse()
        .filter((t) => !!t.decision)
        .map((t) => (
          <Card key={t.id}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm">
                <b>Lần thử {t.seq}</b>{' '}
                <span className="text-xs text-ink-2">
                  gửi {fmtTime(t.sentAt)} · quyết định {fmtTime(t.decidedAt)} · chờ {fmtMin((t.decidedAt || t.sentAt) - t.sentAt)}′
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  t.decision === 'Pass'
                    ? 'bg-ok-soft text-ok'
                    : t.decision === 'Fail'
                      ? 'bg-bad-soft text-bad'
                      : 'bg-warn-soft text-warn'
                }`}
              >
                {t.decision}
              </span>
            </div>
            <div className="mt-1 text-xs text-ink-2">
              QA: <b className="text-ink">{userName(s, t.decidedBy)}</b>
              {t.note ? ` · ${t.note}` : ''}
            </div>
            <div className="mt-1 text-[11px] text-ink-3">Kết quả đã khóa – không ghi đè.</div>
          </Card>
        ))}
    </div>
  );
}

function TrialForm({
  co,
  tr,
  qc,
  onPass,
}: {
  co: Changeover;
  tr: Trial;
  qc: ModelQcPoint[];
  onPass: () => void;
}) {
  const s = useStore();
  const canDecide = s.canOn('qa.decide', co);
  const [checks, setChecks] = useState<Record<string, string>>({});
  const [defects, setDefects] = useState<
    Record<string, { id: string; code: string; severity?: string; location?: string; qty: number; note?: string }>
  >({});
  const [note, setNote] = useState('');
  const [d, setD] = useState({ code: '', location: '', qty: 1, note: '' });

  const addDef = () => {
    if (!d.code) return s.toast('Chọn mã lỗi.', 'bad');
    const dc = (s.config.defectCodes || []).find((x) => x.code === d.code);
    const id = uid('DF');
    setDefects({
      ...defects,
      [id]: { id, code: d.code, severity: dc?.severity || '', location: d.location, qty: Number(d.qty) || 1, note: d.note },
    });
    setD({ code: '', location: '', qty: 1, note: '' });
  };

  const decide = async (dec: QaDecision) => {
    const closed = await decideTrial(s, co, tr, { decision: dec, note, checks, defects });
    if (dec === 'Pass' && closed) onPass();
  };

  return (
    <Card className="border-qa">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Mẫu thử lần {tr.seq} · chờ QA</h3>
        <span className="text-xs text-ink-2">
          gửi {fmtTime(tr.sentAt)} bởi {userName(s, tr.sentBy)}
        </span>
      </div>

      {!canDecide ? (
        <div className="rounded-md bg-surface-2 p-3 text-xs text-ink-2">Chỉ QA được ghi kết quả và quyết định đôi đầu tiên.</div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="text-sm font-semibold">Danh sách kiểm tra (phiên bản {co.refs?.modelB?.rev || '—'})</div>
          {qc.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-ink-3">
                  <tr>
                    <th className="py-2 pr-3">Điểm kiểm tra</th>
                    <th className="py-2 pr-3">Tiêu chuẩn</th>
                    <th className="py-2">Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {qc.map((q) => (
                    <tr key={q.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-semibold">
                        {q.name}
                        {q.critical ? <span className="ml-1 rounded bg-bad-soft px-1 text-[10px] text-bad">Quan trọng</span> : null}
                      </td>
                      <td className="py-2 pr-3 text-ink-2">{q.spec || '—'}</td>
                      <td className="py-2">
                        <Seg
                          value={checks[q.id]}
                          onChange={(v) => setChecks({ ...checks, [q.id]: v })}
                          options={[
                            { v: 'OK', l: 'OK' },
                            { v: 'NG', l: 'NG' },
                            { v: 'NA', l: 'N/A' },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md bg-warn-soft p-2.5 text-xs text-warn">
              Model B chưa có điểm kiểm tra được duyệt trong Thư viện Model.
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5 sm:items-end">
            <Field label="Mã lỗi" className="sm:col-span-2">
              <select className={inputCls} value={d.code} onChange={(e) => setD({ ...d, code: e.target.value })}>
                <option value="">—</option>
                {(s.config.defectCodes || []).map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.code} – {x.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vị trí">
              <input className={inputCls} value={d.location} onChange={(e) => setD({ ...d, location: e.target.value })} placeholder="mũi / gót" />
            </Field>
            <Field label="SL">
              <input type="number" min={1} className={inputCls} value={d.qty} onChange={(e) => setD({ ...d, qty: Number(e.target.value) })} />
            </Field>
            <button type="button" className={`${btnCls} h-9`} onClick={addDef}>
              Thêm lỗi
            </button>
          </div>

          {vals(defects).length ? (
            <div className="flex flex-col gap-1">
              {vals(defects).map((x) => (
                <div key={x.id} className="flex items-center justify-between rounded bg-surface-2 px-2.5 py-1 text-xs">
                  <span>
                    <b className="font-mono">{x.code}</b> · {x.location || '—'} ×{x.qty}
                  </span>
                  <button
                    type="button"
                    className="font-semibold text-bad"
                    onClick={() => {
                      const n = { ...defects };
                      delete n[x.id];
                      setDefects(n);
                    }}
                  >
                    Bỏ
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <Field label="Nhận xét QA">
            <textarea rows={2} className={textareaCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btnOkCls} min-h-[48px] px-8 text-base`} onClick={() => void decide('Pass')}>
              PASS
            </button>
            <button type="button" className={`${btnBadCls} min-h-[48px] px-8 text-base`} onClick={() => void decide('Fail')}>
              FAIL
            </button>
          </div>
          <div className="text-[11px] text-ink-3">
            Quyết định được ký bởi {s.user?.name} · {fmtDTs(Date.now())}.
          </div>
        </div>
      )}
    </Card>
  );
}

function TabHistory({ co }: { co: Changeover }) {
  const s = useStore();
  const au = vals(co.audit).sort((a, b) => b.at - a.at);
  const ap = vals(co.approvals).sort((a, b) => b.at - a.at);
  const show = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h3 className="mb-3 text-lg font-semibold">Lịch sử xác nhận / phê duyệt</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="py-2 pr-3">Thời điểm</th>
                <th className="py-2 pr-3">Người</th>
                <th className="py-2 pr-3">Vai trò</th>
                <th className="py-2 pr-3">Hành động</th>
                <th className="py-2">Nội dung</th>
              </tr>
            </thead>
            <tbody>
              {ap.map((a) => (
                <tr key={a.id} className="border-b border-line/60">
                  <td className="py-2 pr-3 font-mono">{fmtDTs(a.at)}</td>
                  <td className="py-2 pr-3">{a.byName || userName(s, a.by)}</td>
                  <td className="py-2 pr-3">{roleName(a.role)}</td>
                  <td className="py-2 pr-3 font-semibold">{a.action}</td>
                  <td className="py-2">{a.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Nhật ký thay đổi</h3>
          <span className="text-xs text-ink-3">{au.length} bản ghi</span>
        </div>
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="py-2 pr-3">Thời điểm</th>
                <th className="py-2 pr-3">Người</th>
                <th className="py-2 pr-3">Hành động</th>
                <th className="py-2 pr-3">Đối tượng</th>
                <th className="py-2 pr-3">Trước</th>
                <th className="py-2 pr-3">Sau</th>
                <th className="py-2">Lý do</th>
              </tr>
            </thead>
            <tbody>
              {au.map((a) => (
                <tr key={a.id} className="border-b border-line/60">
                  <td className="py-2 pr-3 font-mono">{fmtDTs(a.at)}</td>
                  <td className="py-2 pr-3">{a.byName}</td>
                  <td className="py-2 pr-3 font-mono">{a.action}</td>
                  <td className="py-2 pr-3 font-mono">{a.field || ''}</td>
                  <td className="py-2 pr-3">{show(a.before)}</td>
                  <td className="py-2 pr-3">{show(a.after)}</td>
                  <td className="py-2">{a.reason || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
