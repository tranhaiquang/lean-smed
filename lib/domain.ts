import { DEFAULT_UNPLANNED_REASONS, LEGACY_ROLES, ROLES, STATUS } from './constants';
import type { StoreContextValue } from './store';
import type {
  Activity,
  AlertConfig,
  Changeover,
  ChecklistTask,
  CoKpi,
  CoStatus,
  Model,
  ModelRevision,
  QaDecision,
  Sop,
  SopRevision,
  Trial,
} from './types';
import { by, deepMerge, mins, pad, shiftWindowContains, uid, vals } from './utils';

export function roleName(r?: string | null): string {
  if (!r) return '—';
  return ROLES[r] || LEGACY_ROLES[r] || r;
}

export function userName(s: StoreContextValue, id?: string | null): string {
  if (!id) return '—';
  const u = (s.config.users || []).find((x) => x.id === id);
  return u?.name || id;
}

export function lineName(s: StoreContextValue, id?: string | null): string {
  if (!id) return '—';
  const l = (s.config.lines || []).find((x) => x.id === id);
  return l?.name || id;
}

export function modelLabel(s: StoreContextValue, id?: string | null): string {
  if (!id) return '—';
  const m = s.data.models[id];
  return m ? `${m.code}${m.name ? ` · ${m.name}` : ''}` : id;
}

export function modelShort(s: StoreContextValue, id?: string | null): string {
  if (!id) return '—';
  return s.data.models[id]?.code || id;
}

export function revOf(s: StoreContextValue, modelId?: string, revKey?: string): ModelRevision | null {
  if (!modelId || !revKey) return null;
  return s.data.models[modelId]?.revisions?.[revKey] || null;
}

export function effectiveRev(m?: Model | null): ModelRevision | null {
  if (!m?.revisions) return null;
  const approved = Object.values(m.revisions).filter((r) => r.status === 'Approved' || r.status === 'Superseded');
  if (!approved.length) return null;
  return approved.sort((a, b) => String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')))[0];
}

export function effectiveSop(sop?: Sop | null): SopRevision | null {
  if (!sop?.revisions) return null;
  const approved = Object.values(sop.revisions).filter((r) => r.status === 'Approved' || r.status === 'Superseded');
  if (!approved.length) return null;
  return approved.sort((a, b) => String(b.effectiveFrom || '').localeCompare(String(a.effectiveFrom || '')))[0];
}

export function findSopFor(s: StoreContextValue, modelId?: string): Sop | null {
  if (!modelId) return null;
  return vals(s.data.sops).find((sop) => sop.status !== 'Archived' && (sop.models || []).includes(modelId)) || null;
}

export function alertCfg(s: StoreContextValue, lineId?: string): AlertConfig {
  const a = s.config.alerts || {};
  const byLine = lineId ? a.byLine?.[lineId] ?? (a[lineId] as AlertConfig | undefined) ?? {} : {};
  return {
    prepWarnMin: byLine.prepWarnMin ?? a.default?.prepWarnMin ?? a.prepWarnMin ?? 30,
    warnTargetPct: byLine.warnTargetPct ?? (a.warnTargetPct as number) ?? 80,
    overTargetPct: byLine.overTargetPct ?? (a.overTargetPct as number) ?? 100,
    maxTrials: byLine.maxTrials ?? (a.maxTrials as number) ?? 3,
    qaWaitMin: byLine.qaWaitMin ?? (a.qaWaitMin as number) ?? 15,
  };
}

export function unplannedReasons(s: StoreContextValue) {
  return s.config.unplannedReasons?.length ? s.config.unplannedReasons : DEFAULT_UNPLANNED_REASONS;
}

export const isUnplanned = (co?: Changeover | null) => co?.coType === 'unplanned';

export function autoShiftId(s: StoreContextValue, plannedStart?: number): string | undefined {
  if (!plannedStart) return undefined;
  const hit = (s.config.shifts || []).find((sh) => shiftWindowContains(plannedStart, sh.start, sh.end));
  return hit?.id;
}

export function newCoId(s: StoreContextValue, lineId: string, t = Date.now()): string {
  const d = new Date(t);
  const ds = `${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  let id: string;
  do {
    id = `CO-${ds}-${lineId}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  } while (s.data.changeovers[id]);
  return id;
}

export function approvalRec(s: StoreContextValue, action: string, note = '') {
  const id = uid('AP');
  return {
    [id]: {
      id,
      at: Date.now(),
      by: s.user?.id,
      byName: s.user?.name,
      role: s.user?.role,
      action,
      note,
    },
  };
}

export function buildChecklist(s: StoreContextValue, co: Changeover): { checklist: Record<string, ChecklistTask> } {
  const tpl = s.config.checklistTemplate || [];
  const out: Record<string, ChecklistTask> = {};
  let n = 0;
  for (const item of tpl) {
    n++;
    const id = `PREP-${String(n).padStart(3, '0')}`;
    const role = item.ownerRole || 'leader';
    out[id] = {
      id,
      order: n,
      desc: item.desc,
      cat: item.cat || 'Machine',
      type: item.type || 'External',
      ownerRole: role,
      ownerUser: co.assigned?.[role] || null,
      critical: !!item.critical,
      acceptance: item.acceptance || '',
      dueAt: co.plannedStart ? co.plannedStart - (item.offsetMin || 20) * 60000 : null,
      status: 'NotStarted',
    };
  }
  return { checklist: out };
}

export function mergeIntervals(intervals: [number, number][]): number {
  if (!intervals.length) return 0;
  const sorted = intervals
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  if (!sorted.length) return 0;
  let [cs, ce] = sorted[0];
  let total = 0;
  for (let i = 1; i < sorted.length; i++) {
    const [a, b] = sorted[i];
    if (a <= ce) ce = Math.max(ce, b);
    else {
      total += ce - cs;
      cs = a;
      ce = b;
    }
  }
  return total + (ce - cs);
}

export function coKpi(s: StoreContextValue, co: Changeover, now = Date.now()): CoKpi {
  const ev = co.events || {};
  const endEvent = s.config.kpi?.endEvent === 'release' ? ev.releasedAt : ev.firstPairApprovedAt;
  const end = endEvent || ev.closedAt || null;
  const start = ev.lineStopAt || null;
  const running = !!(start && !end && co.status !== 'Cancelled');
  const internalMs = start ? Math.max(0, (end || now) - start) : 0;

  const acts = vals(co.activities);
  const dtIntervals: [number, number][] = [];
  const waitIntervals: [number, number][] = [];
  const delayMs: Record<string, number> = {};
  let laborMs = 0;

  for (const a of acts) {
    if (!a.startAt) continue;
    const ae = a.endAt || now;
    const dur = Math.max(0, ae - a.startAt);
    if (a.type !== 'Waiting') laborMs += dur;
    if (a.downtime) dtIntervals.push([a.startAt, ae]);
    if (a.type === 'Waiting') {
      waitIntervals.push([a.startAt, ae]);
      const code = a.delayCode || 'OTHER';
      delayMs[code] = (delayMs[code] || 0) + dur;
    }
  }

  const downtimeMs = mergeIntervals(dtIntervals);
  const waitingMs = mergeIntervals(waitIntervals);
  const targetMs = co.targetMin ? co.targetMin * 60000 : null;
  const varianceMs = targetMs != null && start ? internalMs - targetMs : null;
  const met = targetMs != null && end ? internalMs <= targetMs : null;

  const tasks = vals(co.checklist);
  const req = tasks.filter((t) => !(t.status === 'NA' && t.naApprovedBy));
  const crit = req.filter((t) => t.critical);
  const non = req.filter((t) => !t.critical);
  const cut = ev.lineStopAt || now;
  const doneBefore = (t: ChecklistTask) => t.status === 'Done' && t.completedAt && t.completedAt <= cut;
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);

  const trials = vals(co.trials).sort(by('seq'));
  const firstTrial = trials[0];
  const firstPass = firstTrial?.decision ? firstTrial.decision === 'Pass' : null;

  const rampRows = vals(co.rampup);
  const rampMs = ev.releasedAt && ev.stableAt ? Math.max(0, ev.stableAt - ev.releasedAt) : 0;
  const rampLoss = rampRows.reduce((sum, r) => sum + Math.max(0, (r.target || 0) - (r.actual || 0)), 0);

  return {
    internalMs,
    downtimeMs,
    laborMs,
    waitingMs,
    targetMs,
    varianceMs,
    met,
    running,
    end,
    prepPct: pct(req.filter(doneBefore).length, req.length),
    prepCritPct: pct(crit.filter(doneBefore).length, crit.length),
    prepNonPct: pct(non.filter(doneBefore).length, non.length),
    prepDoneNow: pct(req.filter((t) => t.status === 'Done').length, req.length),
    tasksTotal: req.length,
    critOpen: crit.filter((t) => t.status !== 'Done').length,
    blocked: tasks.filter((t) => t.status === 'Blocked').length,
    firstPass,
    trialsCount: trials.length,
    rampMs,
    rampLoss,
    delayMs,
  };
}

export function snapshotKpi(s: StoreContextValue, co: Changeover) {
  const k = coKpi(s, co);
  return {
    internalMin: mins(k.internalMs),
    downtimeMin: mins(k.downtimeMs),
    laborMin: mins(k.laborMs),
    waitingMin: mins(k.waitingMs),
    targetMin: co.targetMin,
    baselineMin: co.baselineMin,
    met: k.met,
    firstPass: k.firstPass,
    trials: k.trialsCount,
    prepPct: k.prepPct,
    prepCritPct: k.prepCritPct,
    rampMin: mins(k.rampMs),
    rampLoss: k.rampLoss,
    at: Date.now(),
  };
}

export interface GateItem {
  ok: boolean;
  text: string;
}

export function gateCheck(s: StoreContextValue, co: Changeover, to: CoStatus): GateItem[] {
  const g: GateItem[] = [];
  const add = (ok: unknown, text: string) => g.push({ ok: !!ok, text });
  const u = s.user;
  const unp = isUnplanned(co);

  if (to === 'Planned') {
    add(s.can(unp ? 'co.unplanned' : 'co.plan'), unp ? 'Có quyền tạo chuyển đổi đột xuất' : 'Có quyền lập kế hoạch');
    add(co.lineId && (s.config.lines || []).some((l) => l.id === co.lineId && l.status !== 'Inactive'), 'Chuyền đang hoạt động');
    add(s.inScope(co.lineId), 'Chuyền nằm trong phạm vi phân quyền của bạn');
    add(co.modelA, 'Đã chọn Model A');
    add(co.modelB, 'Đã chọn Model B');
    add(!co.modelA || !co.modelB || co.modelA !== co.modelB || co.reSetup, 'Model A khác Model B (hoặc đánh dấu làm lại setup)');
    add((co.targetMin || 0) > 0, 'Có thời gian chuyển đổi mục tiêu (Internal)');
    add(!co.targetOverride || (co.targetOverride.reason && co.targetOverride.by), 'Ghi đè Target có lý do và người có quyền');
    const ow = (s.config.users || []).find((x) => x.id === co.owner);
    add(ow && ow.active !== false, 'Người phụ trách đang hoạt động');
    for (const r of unp ? ['leader'] : ['leader', 'ie', 'tech', 'qa', 'material']) {
      add(co.assigned?.[r], `Đã phân công ${roleName(r)}`);
    }
  }
  if (to === 'Preparing') {
    add(s.can('checklist.edit') || s.can('co.plan'), 'Có quyền bắt đầu chuẩn bị');
    add(vals(co.checklist).length > 0, 'Checklist đã được tạo');
  }
  if (to === 'Ready') {
    add(
      s.can('co.ready'),
      s.can('co.ready')
        ? 'Tổ trưởng xác nhận sẵn sàng dừng'
        : `Tổ trưởng xác nhận sẵn sàng dừng – ${userName(s, co.assigned?.leader)} cần đăng nhập để bấm`,
    );
    const crit = vals(co.checklist).filter((t) => t.critical);
    const open = crit.filter((t) => !(t.status === 'Done' || (t.status === 'NA' && t.naApprovedBy)));
    const exc = co.exception?.approvedBy;
    add(
      open.length === 0 || exc,
      open.length
        ? `Còn ${open.length} hạng mục quan trọng chưa xong${exc ? ' (đã có ngoại lệ được duyệt)' : ''}`
        : 'Tất cả hạng mục quan trọng đã hoàn tất',
    );
  }
  if (to === 'InChangeover') {
    add(s.can('co.execute'), 'Có quyền thực hiện chuyển đổi');
  }
  if (to === 'Closed') {
    add(s.can('co.close') || s.can('release') || u?.role === 'admin', 'Có quyền đóng / cho chạy (Giám sát/IE/QA/Admin)');
    if (co.status === 'AwaitingQuality') {
      const tr = vals(co.trials).filter((t) => t.decision).sort(by('seq')).pop();
      add(tr && tr.decision === 'Pass', 'Lần thử gần nhất được QA Pass');
      add(!vals(co.trials).some((t) => !t.decision), 'Không còn mẫu thử đang chờ quyết định');
    }
    const acts = vals(co.activities);
    add(!acts.some((a) => !a.endAt), 'Tất cả hoạt động đã dừng bấm giờ');
    add(!acts.some((a) => a.type === 'Waiting' && !a.delayCode), 'Mọi khoảng chờ đều có mã lý do chờ');
  }
  return g;
}

export const gateOk = (g: GateItem[]) => g.every((x) => x.ok);

export async function transition(
  s: StoreContextValue,
  co: Changeover,
  to: CoStatus,
  opts: { note?: string; extraPatch?: Record<string, unknown> } = {},
): Promise<boolean> {
  const merged = opts.extraPatch ? deepMerge(co, opts.extraPatch) : co;
  const g = gateCheck(s, merged, to);
  if (!gateOk(g)) {
    s.toast(`Chưa đủ điều kiện: ${g.filter((x) => !x.ok).map((x) => x.text).join('; ')}`, 'bad');
    return false;
  }
  const now = Date.now();
  const ev: Record<string, number> = {};
  const evMap: Partial<Record<CoStatus, string>> = {
    Planned: 'plannedAt',
    Preparing: 'prepStartAt',
    Ready: 'readyAt',
    InChangeover: 'lineStopAt',
    Released: 'releasedAt',
    StableRun: 'stableAt',
    Closed: 'closedAt',
  };
  if (evMap[to]) ev[evMap[to]!] = now;

  const patch: Record<string, unknown> = {
    status: to,
    statusAt: now,
    events: ev,
    approvals: approvalRec(s, `→ ${STATUS[to]?.l || to}`, opts.note),
    ...(opts.extraPatch || {}),
  };

  if (to === 'Planned') {
    if (!vals(co.checklist).length) Object.assign(patch, buildChecklist(s, co));
    const sop = findSopFor(s, co.modelB);
    if (sop) {
      const r = effectiveSop(sop);
      if (r) {
        const rk = Object.keys(sop.revisions || {}).find((k) => sop.revisions?.[k] === r);
        patch.refs = { ...(co.refs || {}), sop: { id: sop.id, rev: r.rev, revKey: rk } };
      }
    }
  }

  if (to === 'InChangeover') {
    if (!co.events?.readyAt) ev.readyAt = now;
    const sop = co.refs?.sop ? s.data.sops[co.refs.sop.id] : null;
    const sopRev = sop && co.refs?.sop?.revKey ? sop.revisions?.[co.refs.sop.revKey] : null;
    const lib = (
      sopRev?.steps?.length
        ? sopRev.steps.map((st, i) => ({ id: `SOP${i + 1}`, name: st.text, type: st.type || 'Internal', stdMin: st.stdMin ?? null }))
        : s.config.activityLibrary || []
    ).filter((a) => a.type !== 'External' && a.type !== 'Rampup');

    const existing = vals(co.activities);
    const acts: Record<string, Activity> = {};
    let first = !existing.some((x) => x.startAt && !x.endAt);
    let seq = existing.reduce((m, x) => Math.max(m, x.seq ?? -1), -1) + 1;
    for (const a of lib) {
      if (existing.some((x) => x.libId === a.id || (!x.libId && x.name === a.name))) continue;
      const id = uid('ACT');
      const active = first;
      first = false;
      acts[id] = {
        id,
        seq: seq++,
        libId: a.id,
        name: a.name,
        type: a.type || 'Internal',
        stdMin: a.stdMin ?? null,
        startAt: active ? now : 0,
        endAt: null,
        startBy: active ? s.user?.id : undefined,
        team: s.user?.name,
        group: '',
        delayCode: null,
        downtime: true,
        temp: false,
        tempReason: null,
        comment: '',
      };
    }
    if (Object.keys(acts).length) patch.activities = acts;
  }

  if (to === 'Closed') {
    if (!co.events?.releasedAt && co.events?.firstPairApprovedAt) ev.releasedAt = now;
    patch.review = {
      ...(co.review || {}),
      kpiSnapshot: snapshotKpi(s, merged),
      closedBy: s.user?.id,
      closedAt: now,
    };
  }

  await s.coPatch(co, patch, 'status', { before: co.status, after: to, reason: opts.note });
  s.toast(`${co.id}: ${STATUS[to]?.l || to}`, 'ok');
  return true;
}

export function canUpdateTask(s: StoreContextValue, co: Changeover, t: ChecklistTask): boolean {
  if (s.readOnly || ['Closed', 'Cancelled'].includes(co.status)) return false;
  if (!s.user || !s.inScope(co.lineId)) return false;
  if (s.user.role === 'admin') return true;
  if (!s.can('checklist.update')) return false;
  if (s.can('co.plan') || s.can('co.ready')) return true;
  return t.ownerUser === s.user.id || t.ownerRole === s.user.role;
}

export async function updateTask(
  s: StoreContextValue,
  co: Changeover,
  t: ChecklistTask,
  patch: Partial<ChecklistTask>,
  action = 'task.status',
): Promise<boolean> {
  if (!canUpdateTask(s, co, t)) {
    s.toast('Bạn không có quyền cập nhật hạng mục này.', 'bad');
    return false;
  }
  const u = s.user!;
  const isAdm = u.role === 'admin';
  if (patch.status === 'Blocked' && !(patch.blockReason || t.blockReason) && !isAdm) {
    s.toast('Bắt buộc ghi lý do bị chặn.', 'bad');
    return false;
  }
  if (patch.status === 'NA' && !(patch.naReason || '').trim() && !isAdm) {
    s.toast('Bắt buộc ghi lý do N/A.', 'bad');
    return false;
  }
  const now = Date.now();
  const p: Partial<ChecklistTask> = { ...patch };
  if (patch.status === 'Done') {
    p.completedAt = now;
    p.durationMs = null;
    p.completedBy = u.id;
    p.verifiedAt = now;
    p.verifiedBy = u.id;
  } else if (patch.status === 'InProgress' || patch.status === 'NotStarted') {
    p.completedAt = null;
    p.verifiedAt = null;
    p.verifiedBy = null;
  }
  if (patch.status === 'NA') {
    p.naRequestedBy = u.id;
    p.naApprovedBy = null;
  }
  await s.coPatch(co, { checklist: { [t.id]: p } }, action, {
    field: t.id,
    before: t.status,
    after: patch.status,
    reason: patch.blockReason || patch.naReason || undefined,
  });
  return true;
}

export async function addTask(s: StoreContextValue, co: Changeover, data: Partial<ChecklistTask>) {
  const n = vals(co.checklist).length + 1;
  const id = `PREP-${String(n).padStart(3, '0')}`;
  const task: ChecklistTask = {
    id,
    order: n,
    desc: data.desc || '',
    cat: data.cat || 'Machine',
    type: data.type || 'External',
    ownerRole: data.ownerRole || 'leader',
    ownerUser: data.ownerUser || co.assigned?.[data.ownerRole || 'leader'] || null,
    critical: !!data.critical,
    acceptance: data.acceptance || '',
    dueAt: co.plannedStart || null,
    status: 'NotStarted',
  };
  await s.coPatch(co, { checklist: { [id]: task } }, 'task.add', { field: id, after: task.desc });
  s.toast('Đã thêm hạng mục chuẩn bị.', 'ok');
}

export async function approveNA(s: StoreContextValue, co: Changeover, t: ChecklistTask) {
  if (!s.canOn('na.approve', co)) {
    s.toast('Chỉ Giám sát sản xuất / Admin duyệt N/A.', 'bad');
    return;
  }
  await s.coPatch(co, { checklist: { [t.id]: { naApprovedBy: s.user?.id } } }, 'na.approve', {
    field: t.id,
    after: 'NA Approved',
  });
  s.toast('Đã duyệt N/A.', 'ok');
}

export async function startActivity(
  s: StoreContextValue,
  co: Changeover,
  info: Partial<Activity> & { name: string },
) {
  if (!s.canOn('co.execute', co)) {
    s.toast('Bạn không có quyền bấm giờ.', 'bad');
    return;
  }
  const id = uid('ACT');
  const act: Activity = {
    id,
    libId: info.libId,
    name: info.name,
    type: info.type || 'Internal',
    stdMin: info.stdMin ?? null,
    startAt: Date.now(),
    endAt: null,
    startBy: s.user?.id,
    team: s.user?.name,
    group: info.group || '',
    delayCode: info.delayCode || null,
    downtime: info.downtime ?? true,
    comment: info.comment || '',
  };
  await s.coPatch(co, { activities: { [id]: act } }, 'activity.start', { field: id, after: act.name });
}

export async function stopActivity(s: StoreContextValue, co: Changeover, a: Activity) {
  if (!s.canOn('co.execute', co)) {
    s.toast('Bạn không có quyền bấm giờ.', 'bad');
    return;
  }
  if (!a.startAt || a.endAt) {
    s.toast('Hoạt động này chưa bắt đầu hoặc đã hoàn thành.', 'bad');
    return;
  }
  const now = Date.now();
  const activities: Record<string, Partial<Activity>> = {
    [a.id]: { endAt: now, endBy: s.user?.id },
  };
  const next = vals(co.activities)
    .filter((x) => x.id !== a.id && !x.startAt && !x.endAt)
    .sort((x, y) => (x.seq ?? Infinity) - (y.seq ?? Infinity))[0];
  if (next) activities[next.id] = { startAt: now, startBy: s.user?.id, team: s.user?.name };
  await s.coPatch(
    co,
    { activities },
    'activity.stop',
    { field: a.id, after: `${Math.round((now - a.startAt) / 1000)}s` },
  );
}

export async function editActivity(
  s: StoreContextValue,
  co: Changeover,
  a: Activity,
  patch: Partial<Activity>,
  reason: string,
): Promise<boolean> {
  const closed = co.status === 'Closed';
  const isAdm = s.user?.role === 'admin';
  if (!s.can(closed ? 'time.edit.closed' : 'time.edit')) {
    s.toast('Không có quyền sửa thời gian.', 'bad');
    return false;
  }
  if (!reason.trim() && !isAdm && (patch.startAt !== a.startAt || patch.endAt !== a.endAt)) {
    s.toast('Bắt buộc ghi lý do khi sửa giờ.', 'bad');
    return false;
  }
  const coPatchData: Record<string, unknown> = { activities: { [a.id]: patch } };
  if (closed) coPatchData.review = { ...(co.review || {}), editedAfterClose: true };
  await s.coPatch(co, coPatchData, 'activity.edit', { field: a.id, before: a.startAt, after: patch.startAt, reason });
  s.toast('Đã lưu chỉnh sửa hoạt động.', 'ok');
  return true;
}

export async function deleteActivity(s: StoreContextValue, co: Changeover, a: Activity, reason = '') {
  const closed = co.status === 'Closed';
  const isAdm = s.user?.role === 'admin';
  if (!s.can(closed ? 'time.edit.closed' : 'time.edit')) {
    s.toast('Không có quyền xóa bản ghi thời gian.', 'bad');
    return;
  }
  if (!reason.trim() && !isAdm) {
    s.toast('Bắt buộc ghi lý do xóa.', 'bad');
    return;
  }
  await s.coPatch(co, { activities: { [a.id]: { deleted: true } } }, 'activity.delete', { field: a.id, reason });
  s.toast('Đã xóa hoạt động.', 'ok');
}

export async function sendTrial(s: StoreContextValue, co: Changeover): Promise<boolean> {
  if (!s.canOn('co.execute', co)) {
    s.toast('Bạn không có quyền gửi mẫu thử.', 'bad');
    return false;
  }
  if (vals(co.trials).some((t) => !t.decision)) {
    s.toast('Đang có mẫu thử chờ QA quyết định.', 'bad');
    return false;
  }
  if (!['InChangeover', 'Rework'].includes(co.status)) {
    s.toast('Chỉ gửi mẫu thử khi đang chuyển đổi hoặc sau khi sửa.', 'bad');
    return false;
  }
  if (co.status === 'Rework') {
    const last = vals(co.trials).sort(by('seq')).pop();
    if (last && !vals(last.corrections).length) {
      s.toast('Ghi ít nhất một hành động sửa trước khi thử lại.', 'bad');
      return false;
    }
  }
  const seq = vals(co.trials).length + 1;
  const id = `TR${seq}`;
  const now = Date.now();
  const qaAct = uid('ACT');
  const patch: Record<string, unknown> = {
    status: 'AwaitingQuality',
    statusAt: now,
    trials: {
      [id]: { id, seq, sentAt: now, sentBy: s.user?.id, checks: {}, defects: {}, corrections: {}, decision: null, qaActId: qaAct },
    },
    activities: {
      [qaAct]: {
        id: qaAct,
        name: `QA kiểm tra mẫu lần ${seq}`,
        type: 'Quality',
        startAt: now,
        endAt: null,
        startBy: s.user?.id,
        team: 'QA',
        downtime: true,
        auto: true,
      },
    },
    events: seq === 1 ? { firstTrialAt: now } : {},
  };
  await s.coPatch(co, patch, 'trial.send', { field: id, before: co.status, after: 'AwaitingQuality' });
  s.toast(`Đã gửi mẫu thử lần ${seq} cho QA`, 'ok');
  return true;
}

export async function decideTrial(
  s: StoreContextValue,
  co: Changeover,
  tr: Trial,
  payload: {
    decision: QaDecision;
    note: string;
    checks: Record<string, string>;
    defects: Record<string, { id: string; code: string; severity?: string; location?: string; qty: number; note?: string }>;
  },
): Promise<boolean> {
  if (!s.canOn('qa.decide', co)) {
    s.toast('Chỉ QA được quyết định đôi đầu tiên.', 'bad');
    return false;
  }
  if (tr.decision) {
    s.toast('Kết quả lần thử đã khóa – không ghi đè.', 'bad');
    return false;
  }
  if (['Fail', 'Rework'].includes(payload.decision) && !Object.keys(payload.defects || {}).length) {
    s.toast('Fail/Rework bắt buộc ghi ít nhất một lỗi.', 'bad');
    return false;
  }
  const qcPts = revOf(s, co.refs?.modelB?.id, co.refs?.modelB?.revKey)?.qcPoints || [];
  if (payload.decision === 'Pass') {
    const missing = qcPts.filter((q) => q.critical && payload.checks?.[q.id] !== 'OK');
    if (missing.length) {
      s.toast(`Chưa thể Pass: điểm kiểm tra quan trọng chưa OK – ${missing.map((q) => q.name).join(', ')}`, 'bad');
      return false;
    }
  }
  const now = Date.now();
  const patch: Record<string, unknown> = {
    trials: {
      [tr.id]: {
        decision: payload.decision,
        note: payload.note || '',
        checks: payload.checks || {},
        defects: payload.defects || {},
        decidedBy: s.user?.id,
        decidedAt: now,
      },
    },
    approvals: approvalRec(s, `QA ${payload.decision} lần ${tr.seq}`, payload.note),
  };
  if (tr.qaActId && co.activities?.[tr.qaActId] && !co.activities[tr.qaActId].endAt) {
    patch.activities = { [tr.qaActId]: { endAt: now, endBy: s.user?.id } };
  }
  if (payload.decision === 'Pass') {
    patch.events = co.events?.firstPairApprovedAt ? {} : { firstPairApprovedAt: now };
    patch.hold = false;
  } else if (payload.decision === 'Hold') {
    patch.hold = true;
  } else {
    patch.status = 'Rework';
    patch.statusAt = now;
  }
  const prevCodes = new Set(
    vals(co.trials)
      .filter((t) => t.decision && t.id !== tr.id)
      .flatMap((t) => vals(t.defects).map((d) => d.code)),
  );
  const repeat = Object.values(payload.defects || {}).some((d) => prevCodes.has(d.code));
  if (payload.decision !== 'Pass' && (tr.seq >= (alertCfg(s, co.lineId).maxTrials || 3) || repeat)) {
    patch.escalated = { at: now, reason: repeat ? 'Lỗi lặp lại' : 'Vượt giới hạn số lần thử' };
  }

  await s.coPatch(co, patch, 'qa.decision', { field: tr.id, after: payload.decision, reason: payload.note });
  s.toast(`QA: ${payload.decision} – lần thử ${tr.seq}`, payload.decision === 'Pass' ? 'ok' : 'bad');

  if (payload.decision === 'Pass') {
    return transition(s, deepMerge(co, patch), 'Closed', { note: 'QA Pass – tự động đóng chuyển đổi' });
  }
  return false;
}

export async function addCorrection(s: StoreContextValue, co: Changeover, tr: Trial, text: string) {
  if (!s.canOn('co.execute', co) && !s.canOn('qa.decide', co)) {
    s.toast('Không có quyền.', 'bad');
    return;
  }
  const id = uid('CR');
  await s.coPatch(
    co,
    { trials: { [tr.id]: { corrections: { [id]: { id, action: text, by: s.user?.id, at: Date.now() } } } } },
    'trial.correction',
    { field: tr.id, after: text },
  );
}

export function coDeletable(s: StoreContextValue, co: Changeover): boolean {
  const u = s.user;
  if (!u || s.readOnly || !s.inScope(co.lineId, u)) return false;
  if (u.role === 'admin' && co.status === 'Closed') return true;
  if (['Draft', 'Cancelled'].includes(co.status) && (s.can('co.cancel', u) || (co.status === 'Draft' && co.createdBy === u.id))) {
    return true;
  }
  return !!(co.isDemo && s.can('config.system', u));
}

export async function cancelCo(s: StoreContextValue, co: Changeover, reason = ''): Promise<boolean> {
  const isAdm = s.user?.role === 'admin';
  if (!s.canOn('co.cancel', co) && !isAdm) {
    s.toast('Không có quyền hủy chuyển đổi.', 'bad');
    return false;
  }
  if (!reason.trim() && !isAdm) {
    s.toast('Bắt buộc ghi lý do hủy.', 'bad');
    return false;
  }
  const now = Date.now();
  await s.coPatch(
    co,
    {
      status: 'Cancelled',
      statusAt: now,
      events: { cancelledAt: now },
      cancel: { reason: reason || '', by: s.user?.id, at: now },
      approvals: approvalRec(s, 'Hủy chuyển đổi', reason),
    },
    'status',
    { before: co.status, after: 'Cancelled', reason },
  );
  s.toast(`Đã hủy ${co.id}`, 'ok');
  return true;
}

export async function deleteCo(s: StoreContextValue, co: Changeover, after?: () => void) {
  if (!coDeletable(s, co)) {
    await s.ask({
      title: `Không thể xóa ${co.id}`,
      okText: 'Đã hiểu',
      body: 'Chuyển đổi đã xác nhận kế hoạch hoặc đang chạy nên không xóa được để giữ truy vết. Hãy dùng nút Hủy.',
    });
    return;
  }
  const r = await s.ask({
    title: `Xóa chuyển đổi ${co.id}`,
    danger: true,
    okText: 'Xóa vĩnh viễn',
    body: `${lineName(s, co.lineId)} · ${modelShort(s, co.modelA)} → ${modelShort(s, co.modelB)} · ${STATUS[co.status]?.l || co.status}. Toàn bộ checklist, ghi chú và lịch sử sẽ bị xóa vĩnh viễn.`,
    fields: [{ k: 'reason', label: 'Lý do xóa', required: true }],
  });
  if (!r) return;
  await s.deleteDoc('changeovers', co.id);
  await s.logGlobal('changeover.delete', co.id, {
    before: { status: co.status, line: co.lineId, modelA: modelShort(s, co.modelA), modelB: modelShort(s, co.modelB) },
    reason: r.reason || '',
  });
  s.toast(`Đã xóa ${co.id}`, 'ok');
  after?.();
}

export function upcomingFor(s: StoreContextValue, now: number) {
  const id = s.user?.id;
  if (!id || s.config.coNotifications?.[id] === false) return [];
  return vals(s.data.changeovers).filter((co) => {
    if (!['Planned', 'Preparing', 'Ready'].includes(co.status) || !co.plannedStart || !s.inScope(co.lineId)) return false;
    const left = co.plannedStart - now;
    if (left <= 0 || left > (alertCfg(s, co.lineId).prepWarnMin ?? 30) * 60000) return false;
    return co.owner === id || Object.values(co.assigned || {}).includes(id) ||
      vals(co.checklist).some((task) => task.ownerUser === id);
  }).sort(by('plannedStart'));
}

export function alertsFor(s: StoreContextValue) {
  const out: { sev: 'bad' | 'warn'; text: string; coId: string; href: string }[] = [];
  for (const co of vals(s.data.changeovers)) {
    if (['Closed', 'Cancelled', 'Draft'].includes(co.status) || !s.inScope(co.lineId)) continue;
    if (co.status === 'AwaitingQuality') {
      const tr = vals(co.trials).sort(by('seq')).pop();
      const waitMin = tr ? Math.round((Date.now() - tr.sentAt) / 60000) : 0;
      if (waitMin >= (alertCfg(s, co.lineId).qaWaitMin || 15)) {
        out.push({ sev: 'warn', text: `${co.id}: chờ QA ${waitMin} phút`, coId: co.id, href: `/co/${co.id}` });
      }
    }
    if (co.status === 'Rework') {
      out.push({ sev: 'bad', text: `${co.id}: QA không đạt – cần sửa / thử lại`, coId: co.id, href: `/co/${co.id}` });
    }
    if (co.status === 'InChangeover') {
      const k = coKpi(s, co);
      const pct = k.targetMs ? (k.internalMs / k.targetMs) * 100 : 0;
      if (pct >= (alertCfg(s, co.lineId).overTargetPct || 100)) {
        out.push({ sev: 'bad', text: `${co.id}: vượt Target (${Math.round(pct)}%)`, coId: co.id, href: `/co/${co.id}` });
      }
    }
    for (const t of vals(co.checklist)) {
      if (t.status === 'Blocked') {
        out.push({ sev: 'bad', text: `${co.id}: bị chặn – ${t.desc}`, coId: co.id, href: `/co/${co.id}` });
      }
    }
  }
  return out;
}
