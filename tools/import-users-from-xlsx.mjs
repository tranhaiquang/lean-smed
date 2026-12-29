/* =====================================================================
 *  Thêm người dùng từ Sheet2 ("Danh sách người tham gia") của
 *  Timeline Triển Khai SMED cho nhà B.xlsx vào app SMED (Supabase).
 *
 *  - Giữ nguyên 35 user cũ; chỉ append user mới (bỏ qua mã NV đã có).
 *  - Thêm luôn các chuyền B01…B11 vào config.lines (B08 không có trong sheet).
 *  - PIN tạm 1234, hash đúng hashPin(), mustChangePin=true.
 *  - Sao lưu config trước khi ghi + ghi 1 dòng audit tháng hiện tại.
 *  - Chạy lại lần 2 không tạo trùng (so theo tên + vai trò + phạm vi).
 *
 *  shortcut: RPC smed_patch trên smed/config đang trả 21000 trên production;
 *  ghi thẳng bảng con smed_users / smed_config_items (view smed_docs tự ghép).
 *  Khi RPC được sửa, đổi lại sang smed_patch.
 *
 *  Chạy:  node tools/import-users-from-xlsx.mjs ["đường-dẫn-file.xlsx"]
 * ===================================================================== */
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const XLSX = process.argv[2] || 'C:/Users/LEAN15/Desktop/Timeline Triển Khai SMED cho nhà B.xlsx';
const PIN = '1234';
const ROLE = { leader:'TT', material:'TC', tech:'BT', qa:'QA', prod:'VSM' };
const REASON = 'Thêm danh sách người tham gia nhà B từ Sheet2 (Timeline triển khai SMED)';

const hashPin = (id, pin) => 'sha256:' + createHash('sha256').update(`smed|${id}|${pin}`, 'utf8').digest('hex');

/* ---------- Đọc Sheet2 bằng openpyxl (Python có sẵn) ---------- */
const PY = `import sys,json,io,openpyxl
sys.stdout=io.TextIOWrapper(sys.stdout.buffer,encoding='utf-8')
ws=openpyxl.load_workbook(sys.argv[1],data_only=True)['Sheet2']
m={4:'leader',5:'material',6:'tech',7:'qa',8:'prod'}
rows=[{'line':str(ws.cell(r,3).value or '').strip(),'name':str(ws.cell(r,c).value or '').strip(),'role':k} for r in range(6,ws.max_row+1) for c,k in m.items() if str(ws.cell(r,c).value or '').strip()]
print(json.dumps(rows,ensure_ascii=False))`;
const rows = JSON.parse(execFileSync('python', ['-c', PY, XLSX], { encoding:'utf8' }));
if (!rows.length) throw new Error('Sheet2 không có người dùng');

/* ---------- Supabase REST ---------- */
const cfgSrc = readFileSync(join(ROOT, 'supabase', 'client', 'supabase-config.js'), 'utf8');
const url = cfgSrc.match(/url:\s*'([^']+)'/)[1];
const anon = cfgSrc.match(/anonKey:\s*'([^']+)'/)[1];
const H = { apikey:anon, Authorization:`Bearer ${anon}`, 'Content-Type':'application/json' };
async function get(path){
  const r = await fetch(`${url}/rest/v1/smed_docs?select=${path}`, { headers:H });
  if (!r.ok) throw new Error('GET ' + path + ' → HTTP ' + r.status + ': ' + await r.text());
  return r.json();
}
async function getTable(table, path){
  const r = await fetch(`${url}/rest/v1/${table}?select=${path}`, { headers:H });
  if (!r.ok) throw new Error('GET ' + table + ' → HTTP ' + r.status + ': ' + await r.text());
  return r.json();
}
async function post(table, records){
  if (!records.length) return;
  const r = await fetch(`${url}/rest/v1/${table}`, { method:'POST',
    headers:{ ...H, Prefer:'return=minimal' }, body:JSON.stringify(records) });
  if (!r.ok) throw new Error(`POST ${table} → HTTP ${r.status}: ` + await r.text());
}

/* ---------- 1. Config hiện tại + SAO LƯU ---------- */
const cfg = (await get('data&coll=eq.smed&id=eq.config'))[0].data;
const oldUsers = Array.isArray(cfg.users) ? cfg.users : [];
const oldLines = Array.isArray(cfg.lines) ? cfg.lines : [];
const bLines = [...new Set(rows.map(r=>r.line).filter(l=>/^B\d+$/.test(l)))].sort((a,b)=>+a.slice(1)-+b.slice(1));
const scope = line => {
  if (line === 'Plant B') return [...bLines];
  const m = line.match(/^B(\d+)-B?(\d+)$/);
  return m ? bLines.filter(id => +id.slice(1) >= +m[1] && +id.slice(1) <= +m[2]) : [line];
};
const suffix = line => line === 'Plant B' ? 'B'
  : line.replace(/^B(\d+)-B?(\d+)$/, (_,a,b) => `B${+a}-${+b}`);

const bkDir = join(ROOT, 'tools', 'backups');
mkdirSync(bkDir, { recursive:true });
const bk = join(bkDir, 'config-before-xlsx-import-' + Date.now() + '.json');
writeFileSync(bk, JSON.stringify({ at:new Date().toISOString(), note:REASON, data:cfg }, null, 2), 'utf8');
console.log('Đã sao lưu config: ' + bk);

/* ---------- 2. User mới + chuyền mới ---------- */
const userKey = u => `${String(u.name||'').trim()}|${u.role}|${(u.lines||[]).join(',')}`;
const usedKeys = new Set(oldUsers.map(userKey));
const usedCodes = new Set(oldUsers.map(u => String(u.code||'').toUpperCase()));
const usedIds = new Set(oldUsers.map(u => u.id));
const add = [];
for (const r of rows){
  const lines = scope(r.line);
  const key = `${r.name}|${r.role}|${lines.join(',')}`;
  if (usedKeys.has(key)) { console.log('  BỎ QUA (đã có): ' + r.name + ' / ' + r.role); continue; }
  usedKeys.add(key);
  const base = `${ROLE[r.role]}-${suffix(r.line)}`;
  let code = base, i = 2;
  while (usedCodes.has(code.toUpperCase())) code = `${base}-${i++}`; // 2 tổ trưởng cùng B01
  usedCodes.add(code.toUpperCase());
  const id = 'U-' + randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();
  if (usedIds.has(id)) throw new Error('Trùng id ' + id);
  usedIds.add(id);
  add.push({ id, code, name:r.name, role:r.role, lines, active:true,
    pinHash:hashPin(id, PIN), mustChangePin:true, createdAt:Date.now(), createdBy:'system' });
}
const lineIds = new Set(oldLines.map(l => l.id));
const addLines = bLines.filter(id => !lineIds.has(id)).map(id => ({ id, name:id, building:'B', floor:'', shifts:['S1','S2'], status:'Active' }));
if (!add.length && !addLines.length) { console.log('Không có gì để thêm — config đã cập nhật.'); process.exitCode = 0; } else {
console.log(`Sẽ thêm ${add.length} người dùng (PIN tạm ${PIN}) và ${addLines.length} chuyền: ${bLines.join(', ')}`);

/* ---------- 3. Ghi bảng con (view smed_docs tự ghép lại) + audit ---------- */
let userOrd = (await getTable('smed_users','ord&order=ord.desc&limit=1'))[0]?.ord ?? -1;
let lineOrd = (await getTable('smed_config_items','ord&kind=eq.lines&order=ord.desc&limit=1'))[0]?.ord ?? -1;
await post('smed_users', add.map((u,i) => ({ id:u.id, data:u, ord:userOrd + 1 + i })));
await post('smed_config_items', addLines.map((l,i) => ({ kind:'lines', id:l.id, data:l, ord:lineOrd + 1 + i })));

const d = new Date(); const month = d.getFullYear() + String(d.getMonth()+1).padStart(2,'0');
const eid = 'AU-' + randomUUID().slice(0,8).toUpperCase();
const entry = { id:eid, at:Date.now(), by:'system', byName:'system · import Sheet2', role:'system',
  action:'user.import.sheet2', entity:'config', field:'users,lines',
  before:{ users:oldUsers.length, lines:oldLines.length },
  after:{ users:oldUsers.length+add.length, lines:oldLines.length+addLines.length }, reason:REASON };
await post('smed_audit_entries', [{ id:eid, month, data:entry }]);
await post('smed_events', [{ coll:'smed', doc_id:'config' }, { coll:'auditlog', doc_id:month }]);

/* ---------- 4. Verify ---------- */
const cfg2 = (await get('data&coll=eq.smed&id=eq.config'))[0].data;
let fail = 0;
for (const u of add){
  const x = (cfg2.users||[]).find(y => y.id === u.id);
  if (!x || x.pinHash !== u.pinHash || x.mustChangePin !== true || x.role !== u.role ||
      JSON.stringify(x.lines) !== JSON.stringify(u.lines)) { fail++; console.error('  SAI: ' + JSON.stringify(x)); }
}
for (const l of addLines) if (!(cfg2.lines||[]).some(x => x.id === l.id)) { fail++; console.error('  THIẾU CHUYỀN: ' + l.id); }
const audit = await get(`data&coll=eq.auditlog&id=eq.${month}`);
if (!audit[0]?.data?.entries?.[eid]) { fail++; console.error('  THIẾU AUDIT ' + month + '/' + eid); }
console.log(`\nVerify: ${add.length-fail}/${add.length} user đúng · tổng ${(cfg2.users||[]).length} user, ${(cfg2.lines||[]).length} chuyền · audit ${month}/${eid}`);
console.log('PIN tạm ' + PIN + ': người dùng sẽ bị bắt đổi ở lần đăng nhập đầu.');
process.exitCode = fail ? 1 : 0;
}
