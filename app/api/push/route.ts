import { timingSafeEqual } from 'node:crypto';
import { pushDB, validEndpoint } from '@/lib/push-server';
import { hashPin } from '@/lib/utils';

export async function POST(req: Request) {
  if (req.headers.get('content-type') !== 'application/json') return new Response(null, { status: 415 });
  const { userId, pin, subscription } = await req.json().catch(() => null) ?? {};
  const { endpoint, keys } = subscription ?? {};
  if (!validEndpoint(endpoint) || typeof userId !== 'string' || !userId || userId.length > 128 ||
      typeof pin !== 'string' || !/^\d{4,8}$/.test(pin) ||
      !/^[\w-]{87}$/.test(keys?.p256dh) || !/^[\w-]{22}$/.test(keys?.auth)) {
    return new Response(null, { status: 400 });
  }
  const db = pushDB();
  const { data: hash, error } = await db.rpc('smed_push_enrollment', { p_user: userId });
  if (error) return new Response(null, { status: 503 });
  const expected = Buffer.from(hash || '');
  const actual = Buffer.from(await hashPin(userId, pin));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return new Response(null, { status: 403 });
  }
  const { data, error: failure } = await db.from('smed_push_devices')
    .insert({ user_id: userId, endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh } })
    .select('id').single();
  if (failure) return new Response(null, { status: 503 });
  return Response.json(data);
}

export async function DELETE(req: Request) {
  const { id } = await req.json().catch(() => null) ?? {};
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 400 });
  const { error } = await pushDB().from('smed_push_devices').delete().eq('id', id);
  return new Response(null, { status: error ? 503 : 204 });
}
