/* Chạy: node --test supabase/test-sequence.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function load(name, deps) {
  const src = readFileSync(new URL(`../${name}.ts`, import.meta.url), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)((p) => deps[p] || require(p), mod, mod.exports);
  return mod.exports;
}

const utils = load('lib/utils', {});
const domain = load('lib/domain', { './constants': load('lib/constants', {}), './utils': utils });
const { vals, deepMerge } = utils;
const { transition, stopActivity, coKpi } = domain;

test('Nhắc lịch mặc định bật, chỉ tắt cho tài khoản đã chọn', () => {
  const co = { status: 'Ready', lineId: 'L', owner: 'A', assigned: { qa: 'B' }, plannedStart: 61000 };
  const s = { user: { id: 'A' }, config: {}, inScope: () => true, data: { changeovers: { co } } };
  const reminders = () => domain.upcomingFor(s, 1000);
  assert.deepEqual(reminders(), [co]);
  s.config.coNotifications = { A: false };
  assert.deepEqual(reminders(), []);
  s.user.id = 'B';
  assert.deepEqual(reminders(), [co]);
  s.user.id = 'A';
  s.config.coNotifications.A = true;
  assert.deepEqual(reminders(), [co]);
});

test('Internal chạy tuần tự, hoàn thành bước trước tự bắt đầu bước sau', async () => {
  const patches = [];
  const s = {
    user: { id: 'U', name: 'NV' },
    config: {
      activityLibrary: [
        { id: 'S1', name: 'Tháo khuôn', type: 'Internal', stdMin: 5 },
        { id: 'S2', name: 'Lắp khuôn', type: 'Internal', stdMin: 7 },
        { id: 'S3', name: 'Chạy thử', type: 'Internal', stdMin: 3 },
        { id: 'E1', name: 'Chuẩn bị dụng cụ', type: 'External', stdMin: 2 },
      ],
    },
    data: { sops: {} },
    canOn: () => true,
    can: () => true,
    toast: () => {},
    coPatch: async (co, patch) => {
      patches.push(patch);
      return deepMerge(co, patch);
    },
  };
  const co0 = {
    id: 'CO-SEQ',
    status: 'Ready',
    targetMin: 30,
    events: { readyAt: Date.now() - 1000 },
    activities: {},
    checklist: {},
    trials: {},
  };
  assert.equal(await transition(s, co0, 'InChangeover'), true);
  let co = deepMerge(co0, patches[0]);
  const steps = vals(co.activities).sort((a, b) => a.seq - b.seq);
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map((x) => [x.seq, x.startAt > 0, !!x.endAt]), [[0, true, false], [1, false, false], [2, false, false]]);
  assert.ok(coKpi(s, co).downtimeMs < 1000, 'chỉ bước đầu tính giờ, các bước chờ không đếm');

  // jsonb không giữ thứ tự khóa: đảo ngược object vẫn chọn đúng bước kế tiếp.
  co = { ...co, activities: Object.fromEntries(Object.entries(co.activities).reverse()) };
  for (let i = 0; i < 3; i++) {
    const acts = vals(co.activities).sort((a, b) => a.seq - b.seq);
    const running = acts.filter((a) => a.startAt && !a.endAt);
    assert.equal(running.length, 1, `chỉ một bước chạy tại bước ${i + 1}`);
    await stopActivity(s, co, running[0]);
    co = deepMerge(co, patches[patches.length - 1]);
    const after = vals(co.activities).sort((a, b) => a.seq - b.seq);
    assert.equal(after[i].endAt > 0, true);
    if (i < 2) {
      assert.equal(after[i + 1].startAt, after[i].endAt);
      assert.equal(after.filter((a) => a.startAt && !a.endAt).length, 1);
    } else {
      assert.equal(after.every((a) => !!a.endAt), true);
    }
  }
  const k = coKpi(s, co);
  const total = vals(co.activities).reduce((sum, a) => sum + (a.endAt - a.startAt), 0);
  assert.equal(k.laborMs, total);
  assert.equal(k.downtimeMs, total);

  const pending = { id: 'ACT-PENDING', name: 'Chưa chạy', type: 'Internal', startAt: 0, endAt: null };
  const before = patches.length;
  await stopActivity(s, co, pending);
  assert.equal(patches.length, before);
});
