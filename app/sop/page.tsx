'use client';

import React from 'react';
import { effectiveSop } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { vals } from '@/lib/utils';
import { Card, Empty } from '@/components/ui';

export default function SopPage() {
  const s = useStore();
  const sops = vals(s.data.sops);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold text-ink">Standard Work / SOP</h1>
      {sops.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {sops.map((sop) => {
            const eff = effectiveSop(sop);
            return (
              <Card key={sop.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-bold">{sop.code}</div>
                    <div className="text-sm text-ink-2">{sop.title}</div>
                  </div>
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">
                    {eff ? `Rev ${eff.rev}` : 'Nháp'}
                  </span>
                </div>
                <div className="mt-2 text-xs text-ink-3">
                  {eff?.steps?.length || 0} bước · Áp dụng {(sop.models || []).length} Model
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Empty title="Chưa có SOP nào" />
      )}
    </div>
  );
}
