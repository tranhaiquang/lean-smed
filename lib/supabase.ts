import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { deepMerge, isObj } from './utils';

const URL_ENV = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const KEY_ENV = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

let client: SupabaseClient | null = null;

export function isLocalMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('db') === 'local') return true;
  return !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(URL_ENV) || KEY_ENV.length < 40;
}

export function getSupabase(): SupabaseClient | null {
  if (isLocalMode()) return null;
  if (!client) {
    client = createClient(URL_ENV, KEY_ENV, {
      auth: { persistSession: true, autoRefreshToken: true },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return client;
}

const LOCAL_PREFIX = 'smed.local.v1.';

function localKey(coll: string, id?: string) {
  return id ? `${LOCAL_PREFIX}${coll}.${id}` : `${LOCAL_PREFIX}${coll}.`;
}

export async function dbGetDoc<T>(coll: string, id: string): Promise<T | null> {
  const sb = getSupabase();
  if (!sb) {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(localKey(coll, id));
    return raw ? (JSON.parse(raw) as T) : null;
  }
  const { data, error } = await sb.from('smed_docs').select('id,data').eq('coll', coll).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? (data.data as T) : null;
}

export async function dbGetColl<T>(coll: string): Promise<Record<string, T>> {
  const sb = getSupabase();
  if (!sb) {
    if (typeof window === 'undefined') return {};
    const prefix = localKey(coll);
    const out: Record<string, T> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const raw = localStorage.getItem(k);
        if (raw) out[k.slice(prefix.length)] = JSON.parse(raw) as T;
      }
    }
    return out;
  }
  const { data, error } = await sb.from('smed_docs').select('id,data').eq('coll', coll).limit(5000);
  if (error) throw error;
  const out: Record<string, T> = {};
  for (const row of data || []) {
    out[String(row.id)] = row.data as T;
  }
  return out;
}

export async function dbSet(coll: string, id: string, data: unknown): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    localStorage.setItem(localKey(coll, id), JSON.stringify(data));
    return;
  }
  const { error } = await sb.rpc('smed_set', { p_coll: coll, p_id: id, p_data: data });
  if (error) throw error;
}

export async function dbPatch(coll: string, id: string, patch: Record<string, unknown>): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    const cur = (await dbGetDoc<Record<string, unknown>>(coll, id)) || {};
    const next = isObj(patch) ? deepMerge(cur, patch) : patch;
    localStorage.setItem(localKey(coll, id), JSON.stringify(next));
    return;
  }
  const { error } = await sb.rpc('smed_patch', { p_coll: coll, p_id: id, p_patch: patch });
  if (error) throw error;
}

export async function dbDelete(coll: string, id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    localStorage.removeItem(localKey(coll, id));
    return;
  }
  const { error } = await sb.rpc('smed_delete', { p_coll: coll, p_id: id });
  if (error) throw error;
}
