/* Chạy: node --test supabase/test-push.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const worker = readFileSync(new URL('../public/smed-sw.js', import.meta.url), 'utf8');

test('Chỉ hiện nhắc lịch đúng thiết bị, đúng giờ và còn hiệu lực', async () => {
  const events = {};
  const shown = [];
  let device = 'A', valid = true, opened, requests = 0;
  const expires = Date.now() + 600_000;
  runInNewContext(worker, {
    self: {
      addEventListener: (type, cb) => { events[type] = cb; },
      registration: { showNotification: (title, opts) => shown.push({ title, ...opts }) },
      clients: { openWindow: (url) => { opened = url; } },
    },
    caches: { open: async () => ({ match: async () => ({ text: () => device }) }) },
    fetch: async () => {
      requests++;
      return { ok: valid, json: async () => ({ co_id: 'CO-TEST', line_id: 'B11', planned_start: expires }) };
    },
  });
  function emit(type, event) {
    let work;
    events[type]({ ...event, waitUntil: (promise) => { work = promise; } });
    return work;
  }
  const push = (override) => emit('push', { data: { json: () => ({ device: 'A', job: 'job', expires, ...override }) } });
  await push({ expires: 1 });
  await push({ device: 'B' });
  assert.equal(requests, 0);
  valid = false;
  await push();
  assert.equal(shown.length, 0);
  valid = true;
  await push();
  assert.equal(shown.length, 1);
  assert.match(shown[0].body, /B11 · CO-TEST/);
  const click = () => emit('notificationclick', { notification: { ...shown[0], close() {} } });
  await click();
  assert.equal(opened, '/co/CO-TEST');
  device = undefined;
  await click();
  assert.equal(opened, '/');
  await push();
  assert.equal(shown.length, 1);
});
