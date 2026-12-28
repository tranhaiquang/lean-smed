'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AlertTriangle, Plus } from 'lucide-react';
import { ACTIVE_STATUSES } from '@/lib/constants';
import { alertsFor, coKpi, lineName, modelShort } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { by, fmtDT, fmtMin, vals } from '@/lib/utils';
import { Card, Empty, Pill, btnPrimaryCls } from '@/components/ui';

export default function DashboardPage() {
  const s = useStore();
  const cos = useMemo(
    () => vals(s.data.changeovers).filter((c) => s.inScope(c.lineId)),
    [s],
  );
  const active = useMemo(() => cos.filter((c) => ACTIVE_STATUSES.includes(c.status)), [cos]);
  const closed = useMemo(() => cos.filter((c) => c.status === 'Closed'), [cos]);
  const alerts = useMemo(() => alertsFor(s), [s]);

  const kpis = useMemo(() => {
    const withInt = closed.map((c) => coKpi(s, c)).filter((k) => k.internalMs > 0);
    const avgMin = withInt.length ? withInt.reduce((acc, k) => acc + k.internalMs, 0) / withInt.length : null;
    const metList = withInt.filter((k) => k.met != null);
    const metPct = metList.length ? Math.round((metList.filter((k) => k.met).length / metList.length) * 100) : null;
    const fpList = withInt.filter((k) => k.firstPass != null);
    const fpPct = fpList.length ? Math.round((fpList.filter((k) => k.firstPass).length / fpList.length) * 100) : null;
    return [
      { label: 'Đang triển khai', value: String(active.length), unit: 'CO', sub: `${cos.length} tổng cộng` },
      { label: 'Internal trung bình', value: avgMin != null ? fmtMin(avgMin) : '—', unit: 'phút', sub: `${closed.length} CO đã đóng` },
      { label: 'Đạt Target', value: metPct != null ? `${metPct}%` : '—', unit: '', sub: `${metList.length} mẫu đo` },
      { label: 'Đạt ngay lần đầu', value: fpPct != null ? `${fpPct}%` : '—', unit: '', sub: `${fpList.length} CO có QA` },
    ];
  }, [active.length, closed, cos.length, s]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-ink">Tổng quan</h1>
          <div className="text-xs text-ink-2">Theo dõi chuyển đổi mã hàng trên các chuyền phụ trách</div>
        </div>
        {s.can('co.create') || s.can('co.unplanned') ? (
          <Link href="/new" className={btnPrimaryCls}>
            <Plus className="h-4 w-4" />
            Tạo chuyển đổi
          </Link>
        ) : null}
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-lg border border-line bg-surface p-4 shadow-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-3">{k.label}</div>
            <div className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
              {k.value}
              {k.unit ? <span className="ml-1 text-xs font-normal text-ink-2">{k.unit}</span> : null}
            </div>
            <div className="text-[11.5px] text-ink-3">{k.sub}</div>
          </div>
        ))}
      </div>

      {alerts.length ? (
        <Card className="border-warn/50 bg-warn-soft/30">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-warn">
            <AlertTriangle className="h-4 w-4" />
            Cảnh báo đang mở ({alerts.length})
          </div>
          <div className="flex flex-col gap-1.5">
            {alerts.slice(0, 6).map((a, i) => (
              <Link key={i} href={a.href} className="text-xs font-medium text-ink hover:underline">
                <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${a.sev === 'bad' ? 'bg-bad' : 'bg-warn'}`} />
                {a.text}
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Chuyển đổi đang chạy / sắp tới</h3>
          <Link href="/changeovers" className="text-xs font-semibold text-info hover:underline">
            Xem tất cả →
          </Link>
        </div>
        {active.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-3">
                <tr>
                  <th className="py-2 pr-3">Mã</th>
                  <th className="py-2 pr-3">Chuyền</th>
                  <th className="py-2 pr-3">Model A → B</th>
                  <th className="py-2 pr-3">Kế hoạch</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                  <th className="py-2 text-right">Target</th>
                </tr>
              </thead>
              <tbody>
                {active.sort(by('plannedStart')).map((c) => (
                  <tr key={c.id} className="border-b border-line/60 hover:bg-surface-2/50">
                    <td className="py-2.5 pr-3">
                      <Link href={`/co/${c.id}`} className="font-mono text-xs font-semibold text-info hover:underline">
                        {c.id}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">{lineName(s, c.lineId)}</td>
                    <td className="py-2.5 pr-3 text-xs font-semibold">
                      {modelShort(s, c.modelA)} → {modelShort(s, c.modelB)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-ink-2">{fmtDT(c.plannedStart)}</td>
                    <td className="py-2.5 pr-3">
                      <Pill status={c.status} />
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs">{c.targetMin ?? '—'}′</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Chưa có chuyển đổi nào đang chạy">
            Bấm &quot;Tạo chuyển đổi&quot; để bắt đầu kế hoạch mới.
          </Empty>
        )}
      </Card>
    </div>
  );
}
