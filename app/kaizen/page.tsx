'use client';

import React from 'react';
import { KZ_STATUS } from '@/lib/constants';
import { lineName } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { vals } from '@/lib/utils';
import { Card, Empty } from '@/components/ui';

export default function KaizenPage() {
  const s = useStore();
  const items = vals(s.data.kaizen);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">Kaizen & cải tiến</h1>
      {items.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {items.map((k) => (
            <Card key={k.id}>
              <div className="flex items-center justify-between gap-2">
                <b className="text-sm text-ink">{k.title}</b>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">
                  {KZ_STATUS[k.status]?.l || k.status}
                </span>
              </div>
              {k.description ? <p className="mt-1 text-xs text-ink-2">{k.description}</p> : null}
              <div className="mt-2 text-[11px] text-ink-3">
                {k.lineId ? lineName(s, k.lineId) : 'Chung'}
                {k.due ? ` · Hạn ${k.due}` : ''}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty title="Chưa có đề xuất Kaizen nào" />
      )}
    </div>
  );
}
