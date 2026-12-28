'use client';

import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { effectiveRev } from '@/lib/domain';
import { useStore } from '@/lib/store';
import type { Model } from '@/lib/types';
import { uid, vals } from '@/lib/utils';
import { Card, Empty, Modal, Field, btnCls, btnPrimaryCls, inputCls } from '@/components/ui';

export default function ModelsPage() {
  const s = useStore();
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Model | null>(null);

  const models = useMemo(() => {
    const term = q.trim().toLowerCase();
    return vals(s.data.models)
      .filter((m) => !term || `${m.code} ${m.name} ${m.customer || ''}`.toLowerCase().includes(term))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [q, s.data.models]);

  const addModel = async () => {
    const r = await s.ask({
      title: 'Thêm Model mới',
      okText: 'Tạo',
      fields: [
        { k: 'code', label: 'Mã Model', required: true },
        { k: 'name', label: 'Tên Model', required: true },
        { k: 'customer', label: 'Khách hàng' },
      ],
    });
    if (!r) return;
    const id = uid('MDL');
    const m: Model = { id, code: r.code, name: r.name, customer: r.customer || '', status: 'Active', revisions: {} };
    await s.setDoc('models', id, m);
    await s.logGlobal('model.create', id, { after: m.code });
    s.toast(`Đã thêm Model ${m.code}`, 'ok');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink">Thư viện Model</h1>
        {s.can('model.edit') ? (
          <button type="button" className={btnPrimaryCls} onClick={() => void addModel()}>
            <Plus className="h-4 w-4" />
            Thêm Model
          </button>
        ) : null}
      </div>

      <input
        className={`${inputCls} max-w-sm`}
        placeholder="Tìm mã hoặc tên Model…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {models.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {models.map((m) => {
            const eff = effectiveRev(m);
            return (
              <div key={m.id} onClick={() => setSelected(m)} className="cursor-pointer">
                <Card className="transition hover:border-accent">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-sm font-bold text-ink">{m.code}</div>
                      <div className="text-xs text-ink-2">{m.name}</div>
                    </div>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                      {eff ? `Rev ${eff.rev}` : 'Chưa duyệt'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-ink-3">
                    <span>{m.customer || '—'}</span>
                    <span>{eff?.qcPoints?.length || 0} điểm kiểm tra</span>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty title="Chưa có Model nào" />
      )}

      {selected ? (
        <Modal
          wide
          title={`${selected.code} · ${selected.name}`}
          onClose={() => setSelected(null)}
          footer={
            <button type="button" className={btnCls} onClick={() => setSelected(null)}>
              Đóng
            </button>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Khách hàng">
                <div className="text-ink">{selected.customer || '—'}</div>
              </Field>
              <Field label="Trạng thái">
                <div className="text-ink">{selected.status || 'Active'}</div>
              </Field>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase text-ink-3">Phiên bản (Revisions)</h4>
              {Object.values(selected.revisions || {}).length ? (
                <div className="flex flex-col gap-2">
                  {Object.values(selected.revisions || {}).map((r) => (
                    <div key={r.key} className="rounded-md border border-line bg-surface-2/40 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <b>Rev {r.rev}</b>
                        <span className="rounded bg-surface px-2 py-0.5 font-semibold">{r.status}</span>
                      </div>
                      <div className="mt-1 text-ink-2">
                        {r.routing?.length || 0} công đoạn · {r.qcPoints?.length || 0} điểm kiểm tra QA
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-ink-3">Chưa có phiên bản routing / control plan.</div>
              )}
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
