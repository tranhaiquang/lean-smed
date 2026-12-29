/* Chạy: node --test tests/test-sequence.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Load the deployed workflow without booting the browser or connecting to Supabase.
function load() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const src = html.slice(html.indexOf('const I18N_ROWS='), html.indexOf('/* ===================== BOOT'));
  const app = runInNewContext(src + '\n;({Store,Session,computeAlerts,transition,stopActivity,coKpi,deepMerge,planAssignments})', {
    window: {}, document: { querySelector: () => null, documentElement: {} }, htmPreact: {}, setTimeout() {},
  });
  app.Store.raw.config = { users: ['A','B'].map(id => ({ id, role: 'leader', lines: ['*'] })) };
  app.Session.userId = 'A';
  return app;
}

test('Phân công theo chuyền ưu tiên người trực tiếp, sau đó xét CO gần nhất', () => {
  const {Store,planAssignments}=load();
  Store.config.users.push(
    {id:'L1',role:'leader',lines:['1']}, {id:'L2',role:'leader',lines:['1']},
    {id:'X',role:'qa',lines:['1'],active:false}, {id:'Q',role:'qa',lines:['2']}
  );
  Store.raw.changeovers={
    old:{lineId:'1',createdAt:1,status:'Closed',assigned:{leader:'L1'}},
    last:{lineId:'1',createdAt:2,status:'Preparing',assigned:{leader:'L2'}},
    global:{lineId:'1',createdAt:3,status:'Closed',assigned:{leader:'B'}},
    cancelled:{lineId:'1',createdAt:4,status:'Cancelled',assigned:{leader:'L1'}},
    other:{lineId:'2',createdAt:5,status:'Ready',assigned:{leader:'B'}}
  };
  assert.equal(planAssignments('1').leader,'L2');
  assert.equal(planAssignments('1').qa,null);
  assert.equal(planAssignments('2').leader,'B');
  assert.equal(planAssignments('2').qa,'Q');
  assert.equal(planAssignments('').leader,null);
});

test('Nhắc lịch mặc định bật, chỉ tắt cho tài khoản đã chọn', () => {
  const { Store, Session, computeAlerts } = load();
  Store.raw.changeovers.co = { id:'co', status: 'Ready', lineId: 'L', owner: 'A', assigned: { qa: 'B' }, plannedStart: 61000 };
  const reminders = () => computeAlerts(1000).filter(a => a.type === 'upcoming').length;
  assert.equal(reminders(), 1);
  Store.config.coNotifications = { A: false };
  assert.equal(reminders(), 0);
  Session.userId = 'B';
  assert.equal(reminders(), 1);
  Session.userId = 'A';
  Store.config.coNotifications.A = true;
  assert.equal(reminders(), 1);
});

test('Ba bước đầu chạy song song, từ bước 4 chạy tuần tự', async () => {
  const patches = [];
  const { Store, transition, stopActivity, coKpi, deepMerge } = load();
  const vals = Object.values;
  Store.config.activityLibrary = [
        { id: 'S1', name: 'Tháo khuôn', type: 'Internal', stdMin: 5 },
        { id: 'S2', name: 'Lắp khuôn', type: 'Internal', stdMin: 7 },
        { id: 'S3', name: 'Chạy thử', type: 'Internal', stdMin: 3 },
        { id: 'E1', name: 'Chuẩn bị dụng cụ', type: 'External', stdMin: 2 },
        { id: 'S4', name: 'Điều chỉnh', type: 'Internal' },
        { id: 'S5', name: 'Kiểm tra', type: 'Internal' },
  ];
  Store.update = async (_, id, patch) => patches.push(patch);
  const co0 = {
    id: 'CO-SEQ',
    status: 'Ready',
    targetMin: 30,
    events: { readyAt: Date.now() - 1000 },
    activities: {},
    checklist: {},
    trials: {},
  };
  assert.equal(await transition(co0, 'InChangeover'), true);
  let co = deepMerge(co0, patches[0]);
  const steps = vals(co.activities).sort((a, b) => a.seq - b.seq);
  const start=co.events.lineStopAt;
  assert.deepEqual(steps.map(x=>x.startAt), [start,start,start,0,0]);
  assert.equal(coKpi(co, steps[0].startAt + 500).downtimeMs, 500);
  assert.equal(coKpi(co, start + 500).laborMs, 1500);

  // jsonb không giữ thứ tự khóa: đảo ngược object vẫn chọn đúng bước kế tiếp.
  co = { ...co, activities: Object.fromEntries(Object.entries(co.activities).reverse()) };
  for (const [i,expected] of [[1,[0,2]],[0,[2]],[2,[3]],[3,[4]],[4,[]]]) {
    const acts = vals(co.activities).sort((a, b) => a.seq - b.seq);
    await stopActivity(co, acts[i]);
    co = deepMerge(co, patches[patches.length - 1]);
    const after = vals(co.activities).sort((a, b) => a.seq - b.seq);
    assert.equal(after[i].endAt > 0, true);
    assert.deepEqual(after.filter(a=>a.startAt && !a.endAt).map(a=>a.seq),expected);
    if(i===2 || i===3) assert.equal(after[i+1].startAt,after[i].endAt);
  }
  const k = coKpi(co);
  const total = vals(co.activities).reduce((sum, a) => sum + (a.endAt - a.startAt), 0);
  assert.equal(k.laborMs, total);
  assert.equal(k.downtimeMs, co.activities[steps[4].id].endAt-start);

  const pending = { id: 'ACT-PENDING', name: 'Chưa chạy', type: 'Internal', startAt: 0, endAt: null };
  const before = patches.length;
  await stopActivity(co, pending);
  assert.equal(patches.length, before);
});
