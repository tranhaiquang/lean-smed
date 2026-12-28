'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { lineName, modelShort } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { by, fmtTime, vals } from '@/lib/utils';
import { Card, Empty, Pill } from '@/components/ui';

export default function QualityQueuePage() {
  const s = useStore();
  const queue = useMemo(
    () =>
      vals(s.data.changeovers)
        .filter((c) => ['AwaitingQuality', 'Rework'].includes(c.status) && s.inScope(c.lineId))
        .sort(by('statusAt')),
    [s],
  );

  const recent = useMemo(
    () =>
      vals(s.data.changeovers)
        .filter((c) => s.inScope(c.lineId) && vals(c.trials).some((t) => !!t.decision))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 12),
    [s],
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">Hàng chờ kiểm tra đôi đầu (QA)</h1>

      {queue.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {queue.map((c) => {
            const tr = vals(c.trials).sort(by('seq')).pop();
            return (
              <Link key={c.id} href={`/co/${c.id}`} className="block">
                <Card className="transition hover:border-qa">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-info">{c.id}</span>
                    <Pill status={c.status} />
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {lineName(s, c.lineId)} · {modelShort(s, c.modelA)} → {modelShort(s, c.modelB)}
                  </div>
                  <div className="mt-1 text-xs text-ink-2">
                    Lần thử {tr?.seq || 1} · gửi {fmtTime(tr?.sentAt)}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <Empty title="Không có mẫu thử đang chờ QA" />
      )}

      <Card>
        <h3 className="mb-3 text-lg font-semibold">Quyết định gần đây</h3>
        {recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-ink-3">
                <tr>
                  <th className="py-2 pr-3">CO</th>
                  <th className="py-2 pr-3">Chuyền</th>
                  <th className="py-2 pr-3">Model A → B</th>
                  <th className="py-2 pr-3">Số lần thử</th>
                  <th className="py-2">Kết quả cuối</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((c) => {
                  const ts = vals(c.trials).sort(by('seq'));
                  const last = ts[ts.length - 1];
                  return (
                    <tr key={c.id} className="border-b border-line/60">
                      <td className="py-2 pr-3">
                        <Link href={`/co/${c.id}`} className="font-mono font-semibold text-info hover:underline">
                          {c.id}
                        </Link>
                      </td>
                      <td className="py-2 pr-3">{lineName(s, c.lineId)}</td>
                      <td className="py-2 pr-3 font-semibold">
                        {modelShort(s, c.modelA)} → {modelShort(s, c.modelB)}
                      </td>
                      <td className="py-2 pr-3">{ts.length}</td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            last?.decision === 'Pass' ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'
                          }`}
                        >
                          {last?.decision || '—'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-xs text-ink-3">Chưa có dữ liệu.</div>
        )}
      </Card>
    </div>
  );
}
