'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PERMS } from './constants';
import { disablePush } from './push-client';
import { dbDelete, dbGetColl, dbGetDoc, dbPatch, dbSet, getSupabase, isLocalMode } from './supabase';
import type {
  AppConfig,
  AuditEntry,
  Changeover,
  DialogOpts,
  Kaizen,
  Model,
  Sop,
  StoreData,
  User,
} from './types';
import { deepMerge, pad, uid } from './utils';

const SESSION_KEY = 'smed.session.v1';

interface ToastItem {
  id: string;
  msg: string;
  tone: 'ok' | 'bad' | 'info' | 'warn';
}

interface PendingDialog {
  opts: DialogOpts;
  resolve: (val: Record<string, string> | null) => void;
}

const EMPTY_DATA: StoreData = {
  changeovers: {},
  models: {},
  sops: {},
  kaizen: {},
  auditlog: {},
};

export interface StoreContextValue {
  config: AppConfig;
  data: StoreData;
  loading: boolean;
  error: string | null;
  connected: boolean;
  mode: 'cloud' | 'local';
  readOnly: boolean;
  user: User | null;
  toasts: ToastItem[];
  pendingDialog: PendingDialog | null;
  refresh: () => Promise<void>;
  login: (u: User) => void;
  logout: () => void;
  toast: (msg: string, tone?: 'ok' | 'bad' | 'info' | 'warn') => void;
  dismissToast: (id: string) => void;
  ask: (opts: DialogOpts) => Promise<Record<string, string> | null>;
  resolveDialog: (val: Record<string, string> | null) => void;
  can: (perm: string, u?: User | null) => boolean;
  canOn: (perm: string, co: Changeover, u?: User | null) => boolean;
  inScope: (lineId?: string | null, u?: User | null) => boolean;
  coById: (id: string) => Changeover | undefined;
  setDoc: (coll: keyof StoreData, id: string, value: unknown) => Promise<void>;
  patchDoc: (coll: keyof StoreData, id: string, patch: Record<string, unknown>) => Promise<void>;
  deleteDoc: (coll: keyof StoreData, id: string) => Promise<void>;
  updateConfig: (patch: Record<string, unknown>) => Promise<void>;
  auditEntry: (action: string, entity?: string, extra?: Partial<AuditEntry>) => AuditEntry;
  logGlobal: (action: string, entity?: string, extra?: Partial<AuditEntry>) => Promise<void>;
  coPatch: (co: Changeover, patch: Record<string, unknown>, action: string, extra?: Partial<AuditEntry>) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<AppConfig>({});
  const [data, setData] = useState<StoreData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [mode, setMode] = useState<'cloud' | 'local'>('cloud');
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingDialog, setPendingDialog] = useState<PendingDialog | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    function restoreSession(event?: StorageEvent) {
      if (event && event.key !== SESSION_KEY && event.key !== null) return;
      try {
        const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        setSessionUserId(saved?.userId || null);
      } catch {
        setSessionUserId(null);
      }
    }
    restoreSession();
    window.addEventListener('storage', restoreSession);
    setMode(isLocalMode() ? 'local' : 'cloud');
    return () => {
      mounted.current = false;
      window.removeEventListener('storage', restoreSession);
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [cfg, changeovers, models, sops, kaizen, auditlog] = await Promise.all([
        dbGetDoc<AppConfig>('smed', 'config'),
        dbGetColl<Changeover>('changeovers'),
        dbGetColl<Model>('models'),
        dbGetColl<Sop>('sops'),
        dbGetColl<Kaizen>('kaizen'),
        dbGetColl<{ entries?: Record<string, AuditEntry> }>('auditlog'),
      ]);
      if (!mounted.current) return;
      setConfig(cfg || { site: { name: 'SMED' }, lines: [], users: [] });
      setData({ changeovers, models, sops, kaizen, auditlog });
      setError(null);
      setConnected(true);
    } catch (e) {
      if (!mounted.current) return;
      const msg = e instanceof Error ? e.message : 'Không tải được dữ liệu Supabase.';
      setError(msg);
      setConnected(false);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const sb = getSupabase();
    let timer: ReturnType<typeof setInterval> | null = null;
    let channel: ReturnType<NonNullable<typeof sb>['channel']> | null = null;

    if (sb) {
      channel = sb
        .channel('smed_events_next')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'smed_events' }, () => {
          void refresh();
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') setConnected(true);
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConnected(false);
        });
      timer = setInterval(() => {
        void refresh();
      }, 60000);
    }

    return () => {
      if (timer) clearInterval(timer);
      if (sb && channel) void sb.removeChannel(channel);
    };
  }, [refresh]);

  const user = useMemo<User | null>(() => {
    if (!sessionUserId) return null;
    const found = (config.users || []).find((u) => u.id === sessionUserId && u.active !== false);
    return found || null;
  }, [config.users, sessionUserId]);

  const readOnly = false;

  const login = useCallback((u: User) => {
    setSessionUserId(u.id);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: u.id }));
    } catch {
      // ignore storage errors
    }
  }, []);

  const logout = useCallback(() => {
    void disablePush().catch(() => {});
    setSessionUserId(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((msg: string, tone: 'ok' | 'bad' | 'info' | 'warn' = 'info') => {
    const id = uid('TS');
    setToasts((prev) => [...prev.slice(-4), { id, msg, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === 'bad' ? 5000 : 3200);
  }, []);

  const ask = useCallback(
    (opts: DialogOpts) =>
      new Promise<Record<string, string> | null>((resolve) => {
        // Admin bypasses all "Lý do..." inputs automatically
        const isAdm = user?.role === 'admin';
        const fields = isAdm
          ? (opts.fields || []).filter((f) => !/^Lý do/i.test(String(f.label || '').trim()))
          : opts.fields;
        setPendingDialog({ opts: { ...opts, fields }, resolve });
      }),
    [user],
  );

  const resolveDialog = useCallback((val: Record<string, string> | null) => {
    setPendingDialog((cur) => {
      if (cur) cur.resolve(val);
      return null;
    });
  }, []);

  const can = useCallback(
    (perm: string, u: User | null = user): boolean => {
      if (!u) return false;
      if (u.role === 'admin') return true;
      const custom = config.permMatrix?.[perm];
      const allowed = Array.isArray(custom) ? custom : PERMS[perm] || [];
      return allowed.includes(u.role);
    },
    [config.permMatrix, user],
  );

  const inScope = useCallback(
    (lineId?: string | null, u: User | null = user): boolean => {
      if (!u) return false;
      if (u.role === 'admin') return true;
      const lines = u.lines || ['*'];
      if (lines.includes('*')) return true;
      if (!lineId) return true;
      return lines.includes(lineId);
    },
    [user],
  );

  const canOn = useCallback(
    (perm: string, co: Changeover, u: User | null = user): boolean => {
      return !readOnly && can(perm, u) && inScope(co.lineId, u);
    },
    [can, inScope, readOnly, user],
  );

  const coById = useCallback((id: string) => data.changeovers[id], [data.changeovers]);

  const setDoc = useCallback(async (coll: keyof StoreData, id: string, value: unknown) => {
    setData((prev) => ({ ...prev, [coll]: { ...prev[coll], [id]: value } }));
    await dbSet(coll, id, value);
  }, []);

  const patchDoc = useCallback(async (coll: keyof StoreData, id: string, patch: Record<string, unknown>) => {
    setData((prev) => {
      const cur = (prev[coll] as Record<string, unknown>)[id] || {};
      const next = deepMerge(cur, patch);
      return { ...prev, [coll]: { ...prev[coll], [id]: next } };
    });
    await dbPatch(coll, id, patch);
  }, []);

  const deleteDoc = useCallback(async (coll: keyof StoreData, id: string) => {
    setData((prev) => {
      const copy = { ...(prev[coll] as Record<string, unknown>) };
      delete copy[id];
      return { ...prev, [coll]: copy };
    });
    await dbDelete(coll, id);
  }, []);

  const updateConfig = useCallback(async (patch: Record<string, unknown>) => {
    setConfig((prev) => deepMerge(prev, patch));
    await dbPatch('smed', 'config', patch);
  }, []);

  const auditEntry = useCallback(
    (action: string, entity?: string, extra: Partial<AuditEntry> = {}): AuditEntry => ({
      id: uid('AU'),
      at: Date.now(),
      by: user?.id,
      byName: user?.name || 'Hệ thống',
      role: user?.role,
      action,
      entity,
      ...extra,
    }),
    [user],
  );

  const logGlobal = useCallback(
    async (action: string, entity?: string, extra: Partial<AuditEntry> = {}) => {
      const e = auditEntry(action, entity, extra);
      const d = new Date(e.at);
      const monthId = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      await patchDoc('auditlog', monthId, { entries: { [e.id]: e } });
    },
    [auditEntry, patchDoc],
  );

  const coPatch = useCallback(
    async (co: Changeover, patch: Record<string, unknown>, action: string, extra: Partial<AuditEntry> = {}) => {
      const e = auditEntry(action, co.id, extra);
      await patchDoc('changeovers', co.id, {
        ...patch,
        updatedAt: Date.now(),
        audit: { [e.id]: e },
      });
    },
    [auditEntry, patchDoc],
  );

  const value: StoreContextValue = {
    config,
    data,
    loading,
    error,
    connected,
    mode,
    readOnly,
    user,
    toasts,
    pendingDialog,
    refresh,
    login,
    logout,
    toast,
    dismissToast,
    ask,
    resolveDialog,
    can,
    canOn,
    inScope,
    coById,
    setDoc,
    patchDoc,
    deleteDoc,
    updateConfig,
    auditEntry,
    logGlobal,
    coPatch,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
