import webpush from 'web-push';
import { mutedDevices, pushDB, validEndpoint } from '@/lib/push-server';

export const maxDuration = 55;

interface Job extends webpush.PushSubscription {
  job: string;
  device: string;
  planned_start: number;
}

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  const publicKey = process.env.NEXT_PUBLIC_VAPID_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return new Response(null, { status: 503 });
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const db = pushDB();
  const { data, error } = await db.rpc('smed_claim_push');
  if (error) return new Response(null, { status: 503 });
  const muted = await mutedDevices(db, data.map((row: Job) => row.device));
  async function send(row: Job) {
    if (muted.has(row.device)) {
      await db.from('smed_push_jobs').update({ retry_at: 'infinity' }).eq('id', row.job).throwOnError();
      return;
    }
    const TTL = Math.floor((row.planned_start - Date.now()) / 1000);
    if (TTL < 1 || !validEndpoint(row.endpoint)) return;
    try {
      await webpush.sendNotification(row, JSON.stringify({ job: row.job, device: row.device, expires: row.planned_start }),
        { TTL, urgency: 'high', timeout: 6000 });
    } catch (e) {
      if (![404, 410].includes((e as webpush.WebPushError).statusCode)) throw e;
      await db.from('smed_push_devices').delete().eq('id', row.device).throwOnError();
      return;
    }
    await db.from('smed_push_jobs').update({ retry_at: 'infinity' }).eq('id', row.job).throwOnError();
  }
  let failed = 0;
  for (let i = 0; i < data.length; i += 20) {
    const results = await Promise.allSettled(data.slice(i, i + 20).map(send));
    failed += results.filter((r) => r.status === 'rejected').length;
  }
  return Response.json({ claimed: data.length, failed }, { status: failed ? 503 : 200 });
}
