/* =====================================================================
 *  Smoke test cho supabase-client.js — không cần mạng, không cần project.
 *
 *  Kiểm tra đúng "hợp đồng" mà Store (index.html) mong đợi:
 *    db.doc().onSnapshot        → { exists, data() }
 *    db.collection().onSnapshot → { docs: [{ id, data() }] }
 *    set/update/delete          → RPC smed_set / smed_patch / smed_delete
 *    realtime                   → sự kiện smed_events làm reload doc
 *    lỗi 42501                  → mã 'invalid_argument' (để Store khoá ghi)
 *
 *  Chạy:  node --test tests/test-adapter.mjs
 * ===================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const code = fs.readFileSync(path.join(here, '..', 'supabase', 'client', 'supabase-client.js'), 'utf8');

/** Client Supabase giả: đủ bề mặt mà adapter dùng. */
function makeFake() {
  const state = {
    rows: new Map(),          // 'coll\u0000id' -> data
    rpcs: [],
    rpcError: null,
    realtimeCb: null,
    channelState: 'SUBSCRIBED',
    channelName: null,
    realtimeTable: null,
  };

  function select(st) {
    const found = [];
    state.rows.forEach((data, key) => {
      const [coll, id] = key.split('\u0000');
      const hit = st.eqs.every(([k, v]) => (k === 'coll' ? coll === v : id === v));
      if (hit) found.push({ id, data });
    });
    if (st.single) return { data: found[0] || null, error: null };
    return { data: found, error: null };
  }

  const sb = {
    from() {
      const st = { eqs: [], single: false };
      const api = {
        select() { return api; },
        eq(k, v) { st.eqs.push([k, v]); return api; },
        limit() { return api; },
        maybeSingle() { st.single = true; return api; },
        then(res, rej) { return Promise.resolve(select(st)).then(res, rej); },
        catch(rej) { return Promise.resolve(select(st)).catch(rej); },
      };
      return api;
    },
    rpc(name, args) {
      state.rpcs.push({ name, args });
      return Promise.resolve({ error: state.rpcError });
    },
    channel(name) {
      state.channelName = name;
      const ch = {
        on(_type, filter, cb) { state.realtimeTable = filter.table; state.realtimeCb = cb; return ch; },
        subscribe(cb) { cb(state.channelState); return ch; },
        state: 'joined',
      };
      return ch;
    },
  };

  return { sb, state };
}

function load(sandboxOverrides = {}) {
  const { sb, state } = makeFake();
  const sandbox = {
    console: { info() {}, warn() {}, error() {} },
    setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    URLSearchParams, Map, Object, Array, JSON, Promise, Date, Math,
    document: {
      body: { appendChild() {} },
      createElement: () => ({ style: {}, remove() {}, set textContent(v) {} }),
      addEventListener() {},
      visibilityState: 'visible',
    },
    SMED_SUPABASE: { url: 'https://demo-project.supabase.co', anonKey: 'a'.repeat(60) },
    ...sandboxOverrides,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.location = { search: '' };
  sandbox.supabase = { createClient: () => sb };
  vm.runInNewContext(code, sandbox, { filename: 'supabase-client.js' });
  return { sandbox, state, db: sandbox.SMED_DB };
}

const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));
const reload = async (state) => {
  state.realtimeCb({ eventType: 'INSERT', new: { coll: 'smed_events', id: '1', data: {} } });
  await tick(200); // refreshAll có debounce 120ms
};

test('adapter chỉ bật khi đã cấu hình', () => {
  const { sandbox } = load();
  assert.equal(typeof sandbox.SMED_DB.doc, 'function');
  assert.equal(typeof sandbox.SMED_DB.collection, 'function');

  const off = { ...sandbox, SMED_SUPABASE: { url: 'https://YOUR-PROJECT.supabase.co', anonKey: 'x'.repeat(60) } };
  const { sandbox: sb2 } = load({ SMED_SUPABASE: off.SMED_SUPABASE });
  assert.equal(sb2.SMED_DB, undefined, 'placeholder → phải rơi về local');
});

test('URL dán kèm /rest/v1/ vẫn bật được adapter', () => {
  const { sandbox } = load({
    SMED_SUPABASE: { url: 'https://demo-project.supabase.co/rest/v1/', anonKey: 'a'.repeat(60) },
  });
  assert.equal(typeof sandbox.SMED_DB.doc, 'function');
});

test('doc + collection onSnapshot trả đúng shape', async () => {
  const { db, state } = load();

  let cfg;
  db.doc('smed', 'config').onSnapshot((s) => { cfg = s; });
  await tick();
  assert.deepEqual({ ...cfg, data: cfg.data() }, { exists: false, data: undefined });

  state.rows.set('smed\u0000config', { site: { name: 'Nhà máy 1' } });
  await reload(state);
  assert.equal(cfg.exists, true);
  assert.equal(cfg.data().site.name, 'Nhà máy 1');

  let snap;
  db.collection('changeovers').onSnapshot((s) => { snap = s; });
  await tick();
  assert.equal(snap.docs.length, 0);

  state.rows.set('changeovers\u0000CO-1', { id: 'CO-1', status: 'Planned' });
  await reload(state);
  assert.equal(snap.docs.length, 1);
  assert.equal(snap.docs[0].id, 'CO-1');
  assert.equal(snap.docs[0].data().status, 'Planned');

  state.rows.delete('changeovers\u0000CO-1');
  await reload(state);
  assert.equal(snap.docs.length, 0);
});

test('realtime đăng ký đúng bảng smed_events', () => {
  const { db, state } = load();
  db.doc('smed', 'config').onSnapshot(() => {});
  assert.equal(state.channelName, 'smed_events');
  assert.equal(state.realtimeTable, 'smed_events');
});

test('set → smed_set, update → smed_patch, delete → smed_delete', async () => {
  const { db, state } = load();

  await db.doc('changeovers', 'CO-9').set({ id: 'CO-9', status: 'Draft' });
  assert.deepEqual(JSON.parse(JSON.stringify(state.rpcs[0])), {
    name: 'smed_set',
    args: { p_coll: 'changeovers', p_id: 'CO-9', p_data: { id: 'CO-9', status: 'Draft' } },
  });

  await db.doc('auditlog', '202611').update({ entries: { AU1: { id: 'AU1' } } });
  assert.deepEqual(JSON.parse(JSON.stringify(state.rpcs[1])), {
    name: 'smed_patch',
    args: { p_coll: 'auditlog', p_id: '202611', p_patch: { entries: { AU1: { id: 'AU1' } } } },
  });

  await db.collection('kaizen').doc('KZ-1').delete();
  assert.deepEqual(JSON.parse(JSON.stringify(state.rpcs[2])), {
    name: 'smed_delete',
    args: { p_coll: 'kaizen', p_id: 'KZ-1' },
  });
});

test('lỗi quyền 42501 → invalid_argument để Store khoá ghi', async () => {
  const { db, state } = load();
  state.rpcError = { code: '42501', message: 'permission denied' };
  await assert.rejects(
    () => db.doc('sops', 'SOP-1').update({ status: 'Approved' }),
    (e) => e.code === 'invalid_argument',
  );
});
