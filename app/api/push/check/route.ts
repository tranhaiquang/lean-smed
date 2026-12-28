import { mutedDevices, pushDB } from '@/lib/push-server';

// Recheck the schedule and assignment after the push provider's offline queue.
export async function POST(req: Request) {
  const { job, device } = await req.json().catch(() => null) ?? {};
  if (![job, device].every((s) => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s))) {
    return new Response(null, { status: 400 });
  }
  const db = pushDB();
  const { data, error } = await db.from('smed_push_jobs').select('co_id,planned_start,device_id')
    .eq('id', job).eq('device_id', device).maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!data) return new Response(null, { status: 410 });
  if ((await mutedDevices(db, [device])).has(device)) return new Response(null, { status: 410 });
  const due = await db.from('smed_push_due').select('co_id,line_id,planned_start').match(data).maybeSingle();
  if (due.error) return new Response(null, { status: 503 });
  return due.data ? Response.json(due.data) : new Response(null, { status: 410 });
}
