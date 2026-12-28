'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { STATUS } from '@/lib/constants';
import { coDeletable, deleteCo, lineName, modelShort } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { CoStatus } from '@/lib/types';
import { fmtDT, vals } from '@/lib/utils';
import { Card, Empty, Pill, TypeTag, btnPrimaryCls, inputCls } from '@/components/ui';

export default function ChangeoversPage() {
  const s = useStore();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [bld, setBld] = useState('');
  const [lineId, setLineId] = useState('');
  const [modelId, setModelId] = useState('');
  const [coType, setCoType] = useState('');
  const [status, setStatus] = useState('');

  const blds = useMemo(
    () => [...new Set((s.config.lines || []).map((l) => l.building).filter((x): x is string => !!x))].sort(),
    [s.config.lines],
  );

  const lineBld = useMemo(() => {
    const m: Record<string, string> = {};
    for (const l of s.config.lines || []) m[l.id] = l.building || '';
    return m;
  }, [s.config.lines]);

  const list = useMemo(() => {
    const fTs = from ? new Date(`${from}T00:00:00`).getTime() : null;
    const tTs = to ? new Date(`${to}T23:59:59`).getTime() : null;
    return vals(s.data.changeovers)
      .filter((c) => s.inScope(c.lineId))
      .filter((c) => {
        const ts = c.plannedStart || c.createdAt || 0;
        if (fTs && ts < fTs) return false;
        if (tTs && ts > tTs) return false;
        if (bld && lineBld[c.lineId] !== bld) return false;
        if (lineId && c.lineId !== lineId) return false;
        if (modelId && c.modelA !== modelId && c.modelB !== modelId) return false;
        if (coType && (c.coType || 'planned') !== coType) return false;
        if (status && c.status !== status) return false;
        return true;
      })
      .sort((a, b) => (b.plannedStart || b.createdAt || 0) - (a.plannedStart || a.createdAt || 0));
  }, [bld, coType, from, lineBld, lineId, modelId, s, status, to]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink">Chuyển đổi</h1>
        {s.can('co.create') || s.can('co.unplanned') ? (
          <Link href="/new" className={btnPrimaryCls}>
            <Plus className="h-4 w-4" />
            Tạo chuyển đổi
          </Link>
        ) : null}
      </div>

      {/* 7-filter bar (2-column mobile grid) */}
      <Card className="!p-3">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-7">
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Từ ngày
            <input type="date" className={`${inputCls} !h-8 text-xs`} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Đến ngày
            <input type="date" className={`${inputCls} !h-8 text-xs`} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Xưởng
            <select className={`${inputCls} !h-8 text-xs`} value={bld} onChange={(e) => setBld(e.target.value)}>
              <option value="">Tất cả</option>
              {blds.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Chuyền
            <select className={`${inputCls} !h-8 text-xs`} value={lineId} onChange={(e) => setLineId(e.target.value)}>
              <option value="">Tất cả</option>
              {(s.config.lines || [])
                .filter((l) => s.inScope(l.id))
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Model
            <select className={`${inputCls} !h-8 text-xs`} value={modelId} onChange={(e) => setModelId(e.target.value)}>
              <option value="">Tất cả</option>
              {vals(s.data.models).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Loại
            <select className={`${inputCls} !h-8 text-xs`} value={coType} onChange={(e) => setCoType(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="planned">Có kế hoạch</option>
              <option value="unplanned">Đột xuất</option>
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-ink-3">
            Trạng thái
            <select className={`${inputCls} !h-8 text-xs`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tất cả</option>
              {(Object.keys(STATUS) as CoStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS[st].l}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {list.length ? (
        <>
          {/* Desktop table (no Ca column) */}
          <Card className="hidden !p-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-surface-2/60 text-xs text-ink-3">
                  <tr>
                    <th className="px-4 py-2.5">Mã CO</th>
                    <th className="px-3 py-2.5">Chuyền</th>
                    <th className="px-3 py-2.5">Model A → B</th>
                    <th className="px-3 py-2.5">Kế hoạch</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    <th className="px-3 py-2.5 text-right">Target</th>
                    <th className="px-4 py-2.5 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id} className="border-b border-line/60 hover:bg-surface-2/40">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <Link href={`/co/${c.id}`} className="font-mono text-xs font-semibold text-info hover:underline">
                            {c.id}
                          </Link>
                          <TypeTag co={c} />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">{lineName(s, c.lineId)}</td>
                      <td className="px-3 py-2.5 text-xs font-semibold">
                        {modelShort(s, c.modelA)} → {modelShort(s, c.modelB)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-ink-2">{fmtDT(c.plannedStart)}</td>
                      <td className="px-3 py-2.5">
                        <Pill status={c.status} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">{c.targetMin ?? '—'}′</td>
                      <td className="px-4 py-2.5 text-right">
                        {coDeletable(s, c) ? (
                          <button
                            type="button"
                            className="text-xs font-semibold text-bad hover:underline"
                            onClick={() => void deleteCo(s, c)}
                          >
                            Xóa
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="flex flex-col gap-2 md:hidden">
            {list.map((c) => (
              <Link
                key={c.id}
                href={`/co/${c.id}`}
                className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface p-3 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-info">{c.id}</span>
                  <Pill status={c.status} />
                </div>
                <div className="text-sm font-bold">
                  {modelShort(s, c.modelA)} → {modelShort(s, c.modelB)}
                </div>
                <div className="flex items-center justify-between text-xs text-ink-2">
                  <span>{lineName(s, c.lineId)}</span>
                  <span className="font-mono">{fmtDT(c.plannedStart)}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <Empty title="Không tìm thấy chuyển đổi phù hợp" />
      )}
    </div>
  );
}
