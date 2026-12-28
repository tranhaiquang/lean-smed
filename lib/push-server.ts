import { createClient } from '@supabase/supabase-js';

export function pushDB() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing push database configuration');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Check account preferences on older deployments of the push view as well.
export async function mutedDevices(db: ReturnType<typeof pushDB>, ids: string[]) {
  const muted = new Set<string>();
  if (!ids.length) return muted;
  const { data: config } = await db.from('smed_config').select('prefs:data->coNotifications')
    .eq('id', 'config').single().throwOnError();
  const prefs = config?.prefs as Record<string, boolean> | null;
  if (!prefs) return muted;
  const { data } = await db.from('smed_push_devices').select('id,user_id').in('id', ids).throwOnError();
  for (const row of data) if (prefs[row.user_id] === false) muted.add(row.id);
  return muted;
}

export function validEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return endpoint.length <= 2048 && url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      !url.hash && url.href === endpoint && url.pathname.length > 1 &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/.test(url.hostname);
  } catch {
    return false;
  }
}
