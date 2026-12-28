'use client';

import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { STATUS } from '@/lib/constants';
import { coKpi, lineName, modelShort, userName } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { downloadCsv, fmtDTs, fmtMin, vals } from '@/lib/utils';
import { Card, Tabs, btnPrimaryCls } from '@/components/ui';

export default function ReportsPage() {
  const s = useStore();
  const [tab, setTab] = useState('sum');

  const cos = useMemo(
    () => vals(s.data.changeovers).filter((c) => s.inScope(c.lineId) && c.status !== 'Cancelled'),
    [s],
  );
  const closed = useMemo(() => cos.filter((c) => c.status === 'Closed'), [cos]);

  const stats = useMemo(() => {
    const ks = closed.map((c) => coKpi(s, c)).filter((k) => k.internalMs > 0);
    const avg = ks.length ? ks.reduce((a, b) => a + b.internalMs, 0) / ks.length : null;
    const met = ks.filter((k) => k.met != null);
    const fp = ks.filter((k) => k.firstPass != null);
    const totalWait = ks.reduce((a, b) => a + b.waitingMs, 0);
    return [
      { l: 'Tổng CO đã đóng', v: String(closed.length), u: 'CO' },
      { l: 'Internal trung bình', v: avg != null ? fmtMin(avg) : '—', u: 'phút' },
      { l: 'Tỷ lệ đạt Target', v: met.length ? `${Math.round((met.filter((k) => k.met).length / met.length) * 100)}%` : '—', u: '' },
      { l: 'Đạt ngay lần đầu', v: fp.length ? `${Math.round((fp.filter((k) => k.firstPass).length / fp.length) * 100)}%` : '—', u: '' },
      { l: 'Tổng thời gian chờ', v: fmtMin(totalWait), u: 'phút' },
    ].slice(0, 4);
  }, [closed, s]);

  const doExport = () => {
    const rows = cos.map((c) => {
      const k = coKpi(s, c);
      return {
        'Mã CO': c.id,
        Chuyền: lineName(s, c.lineId),
        'Model A': modelShort(s, c.modelA),
        'Model B': modelShort(s, c.modelB),
        'Trạng thái': STATUS[c.status]?.l || c.status,
        'Phụ trách': userName(s, c.owner),
        'Kế hoạch': fmtDTs(c.plannedStart),
        'Dừng chuyền': fmtDTs(c.events?.lineStopAt),
        'Target (phút)': c.targetMin ?? '',
        'Internal (phút)': fmtMin(k.internalMs),
        'Dừng máy (phút)': fmtMin(k.downtimeMs),
        'Chờ (phút)': fmtMin(k.waitingMs),
        'Đạt lần đầu': k.firstPass == null ? '' : k.firstPass ? 'Pass' : 'Fail',
      };
    });
    downloadCsv(`SMED_Export_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    s.toast(`Đã xuất ${rows.length} dòng CSV.`, 'ok');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink">Báo cáo</h1>
        {s.can('export') ? (
          <button type="button" className={btnPrimaryCls} onClick={doExport}>
            <Download className="h-4 w-4" />
            Xuất CSV
          </button>
        ) : null}
      </div>

      {/* 2 tabs per pre-release cleanup */}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'sum', l: 'Tổng hợp & xu hướng' },
          { v: 'exp', l: 'Xuất dữ liệu' },
        ]}
      />

      {tab === 'sum' ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map((st) => (
            <div key={st.l} className="rounded-lg border border-line bg-surface p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">{st.l}</div>
              <div className="mt-1 font-display text-3xl font-bold text-ink">
                {st.v}
                {st.u ? <span className="ml-1 text-xs font-normal text-ink-2">{st.u}</span> : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <h3 className="mb-2 text-lg font-semibold">Xuất dữ liệu chuyển đổi</h3>
          <p className="mb-4 text-sm text-ink-2">
            Tải toàn bộ {cos.length} bản ghi chuyển đổi (không gồm đã hủy) dưới dạng CSV UTF-8 để mở trực tiếp trong Excel.
          </p>
          <button type="button" className={btnPrimaryCls} onClick={doExport}>
            <Download className="h-4 w-4" />
            Tải file CSV
          </button>
        </Card>
      )}
    </div>
  );
}
