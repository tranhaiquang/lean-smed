'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { CAT_VN } from '@/lib/constants';
import { canUpdateTask, lineName, modelShort, roleName, updateTask } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { by, vals } from '@/lib/utils';
import { Card, Empty, Seg, TPill, btnOkCls } from '@/components/ui';

export default function PrepBoardPage() {
  const s = useStore();
  const [cat, setCat] = useState('all');
  const [mine, setMine] = useState(!['prod', 'admin'].includes(s.user?.role || ''));

  const cos = useMemo(
    () =>
      vals(s.data.changeovers)
        .filter((c) => ['Planned', 'Preparing', 'Ready'].includes(c.status) && s.inScope(c.lineId))
        .sort(by('plannedStart')),
    [s],
  );

  const catMap: Record<string, string[] | null> = {
    all: null,
    Material: ['Material'],
    Machine: ['Machine', 'Tooling'],
    People: ['People', 'Layout'],
    Documents: ['Documents', 'Quality'],
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink">Bảng chuẩn bị</h1>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Chỉ việc của tôi
        </label>
      </div>

      <Seg
        value={cat}
        onChange={setCat}
        options={[
          { v: 'all', l: 'Tất cả' },
          { v: 'Material', l: 'Vật tư' },
          { v: 'Machine', l: 'Máy / cữ gá' },
          { v: 'People', l: 'Nhân lực' },
          { v: 'Documents', l: 'Tài liệu / CL' },
        ]}
      />

      {cos.length ? (
        cos.map((co) => {
          const allowCats = catMap[cat];
          const tasks = vals(co.checklist)
            .filter((t) => (!allowCats || allowCats.includes(t.cat)))
            .filter((t) => (!mine || t.ownerUser === s.user?.id || t.ownerRole === s.user?.role))
            .sort(by('order'));
          if (!tasks.length) return null;
          return (
            <Card key={co.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link href={`/co/${co.id}`} className="font-mono text-xs font-semibold text-info hover:underline">
                    {co.id}
                  </Link>
                  <div className="text-base font-bold">
                    {lineName(s, co.lineId)} · {modelShort(s, co.modelA)} → {modelShort(s, co.modelB)}
                  </div>
                </div>
                <span className="text-xs text-ink-2">
                  {tasks.filter((t) => t.status === 'Done').length}/{tasks.length} hoàn thành
                </span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
                {tasks.map((t) => {
                  const ok = canUpdateTask(s, co, t);
                  const done = t.status === 'Done';
                  return (
                    <div key={t.id} className={`flex flex-col gap-2 rounded-lg border border-line bg-surface-2/40 p-3 ${done ? 'opacity-70' : ''}`}>
                      <div className="flex items-start justify-between gap-2">
                        <b className="flex-1 text-xs leading-snug">{t.desc}</b>
                        <span className="text-[11px] text-ink-3">{CAT_VN[t.cat] || ''}</span>
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-2">
                        <span className="text-[11px] text-ink-2">{roleName(t.ownerRole)}</span>
                        {done ? (
                          <span className="text-xs font-semibold text-ok">✓ Xong</span>
                        ) : ok ? (
                          <button
                            type="button"
                            className={`${btnOkCls} !px-2.5 !py-1 text-xs`}
                            onClick={() => void updateTask(s, co, t, { status: 'Done' })}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Xong
                          </button>
                        ) : (
                          <TPill status={t.status} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })
      ) : (
        <Empty title="Không có chuyển đổi đang chuẩn bị" />
      )}
    </div>
  );
}
