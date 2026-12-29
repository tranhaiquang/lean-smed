import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { pushDB, validEndpoint } from '@/lib/push-server';

const cookie = 'smed-push-session';
const lifetime = 30 * 86400;
const options = { httpOnly: true, sameSite: 'strict', path: '/api/push' } as const;

function signature(userId: string, expires: number, hash: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(JSON.stringify(['smed-push-session', userId, expires, hash])).digest('base64url');
}

function matches(a: string, b: string) {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(req: NextRequest) {
  if (req.headers.get('content-type') !== 'application/json') return new Response(null, { status: 415 });
  const { userId, pin, subscription } = await req.json().catch(() => null) ?? {};
  const { endpoint, keys } = subscription ?? {};
  if (typeof userId !== 'string' || !userId || userId.length > 128 ||
      (pin !== undefined && (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin))) ||
      (subscription === undefined ? pin === undefined : !validEndpoint(endpoint) ||
      !/^[\w-]{87}$/.test(keys?.p256dh) || !/^[\w-]{22}$/.test(keys?.auth))) {
    return new Response(null, { status: 400 });
  }
  const db = pushDB();
  let session;
  if (pin !== undefined) {
    const { data: hash, error } = await db.rpc('smed_push_enrollment', { p_user: userId });
    if (error) return new Response(null, { status: 503 });
    const actual = 'sha256:' + createHash('sha256').update(`smed|${userId}|${pin}`).digest('hex');
    if (!hash || !matches(hash, actual)) return new Response(null, { status: 403 });
    const expires = Date.now() + lifetime * 1000;
    session = `${expires}.${signature(userId, expires, hash)}`;
  } else {
    const [time, token] = req.cookies.get(cookie)?.value.split('.') ?? [];
    if (!token || !(Number(time) > Date.now())) return new Response(null, { status: 401 });
    const { data, error } = await db.from('smed_users').select('pin_hash,active').eq('id', userId)
      .order('ord').limit(1).maybeSingle();
    if (error) return new Response(null, { status: 503 });
    if (!data?.pin_hash || data.active === false || !matches(token, signature(userId, Number(time), data.pin_hash))) {
      return new Response(null, { status: 401 });
    }
  }
  let response = new NextResponse(null, { status: 204 });
  if (subscription) {
    const { data, error } = await db.from('smed_push_devices')
      .insert({ user_id: userId, endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh } })
      .select('id').single();
    if (error) return new Response(null, { status: 503 });
    response = NextResponse.json(data);
  }
  if (session) response.cookies.set(cookie, session, { ...options, secure: req.nextUrl.protocol === 'https:', maxAge: lifetime });
  return response;
}

export async function DELETE(req: Request) {
  const { id } = await req.json().catch(() => null) ?? {};
  if (id != null && (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))) return new Response(null, { status: 400 });
  const failure = id && (await pushDB().from('smed_push_devices').delete().eq('id', id)).error;
  const response = new NextResponse(null, { status: failure ? 503 : 204 });
  response.cookies.set(cookie, '', { ...options, maxAge: 0 });
  return response;
}
