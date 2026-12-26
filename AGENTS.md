# SMED Changeover — agent guide

Web app (Vietnamese UI, i18n vi/en/ko) for managing model changeovers on shoe sewing lines: planning → prep checklist → timed changeover → QA first-pair gate → ramp-up → review/Kaizen. It is a no-build, single-file Preact+htm app (`index.html`, ~860 KB) deployed as static files on Vercel, with data in Supabase. There is no package.json, no bundler and no npm dependencies. Node (v24) is only used for the scripts in `tools/` and `supabase/`.

## Layout
- `index.html` — the deployed app. It contains the CSS, vendored htmPreact, the i18n table and all app code in one inline `<script>`.
- `supabase-config.js` (url + anon key), `supabase.min.js` (vendored supabase-js 2.118.0 UMD), `supabase-client.js` (adapter exposing `window.SMED_DB`). `index.html` loads them in that order before the app script.
- `src/` — the same app script split into 38 classic (non-module) files: `core/`, `components/`, `pages/`, `boot.js`. The load order in `src/README.md` is mandatory: shared global scope, `boot.js` last.
- `supabase/schema.sql` — normalized relational tables (`smed_config`, `smed_users`, `smed_changeovers`, `smed_co_items`, `smed_audit_entries`, `smed_events`, etc.) exposed via the `smed_docs` view + `INSTEAD OF` trigger, RPCs `smed_set`/`smed_patch`/`smed_delete`, realtime on `smed_events`, and RLS.
- `tools/` — split/build/sanitize/user-sync scripts. `tools/backups/*.json` are config snapshots written before user syncs.
- `vercel.json` is just `{version, name}` (static). Do not add a catch-all route: it broke serving `.js` files before.
- `HUONG_DAN_SU_DUNG.pdf` — Vietnamese factory-floor user guide with highlighted step-by-step screenshots.

## Commands (all verified in script headers)
```sh
node --test supabase/test-adapter.mjs   # offline adapter contract test
node supabase/verify.mjs                # live check: table, RLS, realtime, merge RPC, delete
node supabase/setup.mjs                 # create schema; needs .env SUPABASE_ACCESS_TOKEN or SUPABASE_DB_URL
node tools/check-split.mjs              # load src/* in one scope, catch ordering/duplicate-global errors
node tools/build-app.mjs                # join src/* -> index_app.html, must equal original 100%
node tools/build-public.mjs --in <file.html> --out <out.html>   # strip window.SMED_SEED (users, PIN hashes, photos)
node tools/split-app.mjs --src index.html [--force]             # re-split into src/
node supabase/import-models.mjs         # bulk-import 11 models (needs .env token/DB URL, anon can't DELETE)
node tools/sync-users-from-seed.mjs [file.html]   # REPLACES config.users on Supabase; backs up first
```
Run locally by opening `index.html` (or `python -m http.server`). Append `?db=local` to force localStorage mode instead of Supabase.

## Data model / Store
- `Store` (`src/core/store.js`) calls `window.claude.use('db')` and falls back to `window.SMED_DB`. API: `Store.set/update/remove(coll,id,…)`, `Store.updateConfig(patch)`.
- Supabase rows: `coll='smed', id='config'` holds the whole config, **including `users[]`** (with `pinHash`). Other rows: `changeovers`, `models`, `sops`, `kaizen`, and `auditlog` (one row per month, `entries{}` keyed by id).
- `update` must merge recursively (`smed_patch`). A shallow merge wipes audit entries.
- PIN hash = `'sha256:' + SHA256('smed|' + userId + '|' + pin)` (`hashPin`, with a pure-JS fallback).
- Every mutation writes an audit entry: `coPatch(...)` for changeovers, `logGlobal(...)` for everything else. Keep this when adding actions.
- Permissions are checked with `can(perm)` / `canOn(perm, co)` against `PERMS`/`PERM_LOCKS` in `constants.js`. Line scope is checked with `inScope(lineId)`.

## Conventions observed
- UI strings are written in Vietnamese (using `Chuyển đổi` / `chuyển đổi` and Lean Manufacturing terms in `Tổng quan` / `Chuyển đổi` tabs, with `I18N_ROWS` updated to match). Translations come from `I18N_ROWS` in `src/core/i18n-rows.js` as rows of `[vi, en, ko]` with `{0}` placeholders. Add a row for every new string.
- `FilterBar` in `index.html` (`FILTER_KEY='smed.filter.v2'`) defaults to first-of-month → today, uses `.inp.sm` with a 2-column mobile grid, shows `Xưởng` only for `admin`, and filters `Chuyền` by `inScope` (plus `building` for `admin`).
- Components use the `html\`...\`` tagged template (htm), not JSX. Dialogs use `ask({title, fields})`, never `confirm`/`prompt`. Feedback uses `toast(msg,'ok'|'bad')`.
- Script headers are Vietnamese `/* ==== */` banners that include a `Chạy:` usage line. Edited copies are kept as `*_edited.*` next to the originals.
- Commit messages are short, often prefixed `SMED: ` (e.g. `SMED: fix mobile responsiveness (...)`).
- Login (`Login()` in `index.html` and `src/pages/login.js`) uses `LOGIN_ROLE_VI` for Vietnamese role tags (with `I18N_ROWS` entries for VI/EN/KO switching) and a plant (`building`) segmented filter derived from `Store.config.lines`. Wrong-PIN error renders in a fixed-height (`20px`) `[role="alert"]` line under `.pin-dots` (not `.note.bad`) so `.pinpad` stays still; PIN retry lockout (`LOCK_KEY`) is removed.
- Checklist & admin rules in `index.html` (`src/` has drifted): `PERMS` includes `'admin'` for `checklist.update`, `checklist.verify`, `co.close`, and `co.cancel`; `canUpdateTask`, `verifyTask`, `cancelCo`, `gateCheck('Closed')`, and `TabReview` also allow `admin` directly (still honoring `Store.readOnly`). `coDeletable` lets `admin` delete `Closed` COs; `Dialog.open` strips `/^Lý do/i` fields for `admin` and reason checks are bypassed in `cancelCo`/`updateTask`/`editActivity`/`deleteActivity`. `updateTask` drops the critical evidence/photo requirement and auto-verifies on `Done` (reopening clears `completedAt`, `verifiedBy`, `verifiedAt`); `verifyTask` allows self-verification; `TaskCard` removes evidence input and `<PhotoInput>` while showing legacy `t.evidence`/`t.photos` read-only.
- Plan form (`#new` in `index.html`): `#pf-shift` (`Ca`) input, all UI `Ca`/`shiftName` displays (`CoTable`, `CoDetail`, `coRow`, `ImportCoModal`), blocking shift checks in `gateCheck('Planned')`, and the `Điều kiện chuyển sang Planned` card are removed; `shiftId` is still auto-derived from `plannedStart` via `shiftWindowContains`. `Target internal time` card is minimized to a compact row. Confirming any plan auto-transitions `Planned` → `Preparing`.
- 3-phase flow in `index.html` (`src/` has drifted): `PHASES` is `['Chuẩn bị','Thực hiện','Kiểm tra đôi đầu']` (Ramp-up, Review, and A/B Compare tabs removed; `Released`/`StableRun` default to `overview`; `Closed` marks all 3 phases `done` `✓`). `Preparing` skips `Bắt đầu chuẩn bị`, drops per-task timers/`durationMs`, and renders `TabPrep`/`TaskCard` in the `.act-tile` grid matching `TabLive` (`TabPrep` green banner removed); completing all checklist tasks turns `NextAction` straight into `DỪNG CHUYỀN · BẮT ĐẦU` with `.blink`. `InChangeover` auto-starts non-`External`/non-`Rampup` activity timers with border glow (`.blink` / `@keyframes glow`), aligns `.act-tile` title/meta rows, replaces `Dừng` with `Hoàn thành`, drops the `Vượt chuẩn` popup and `Hoạt động tạm` button, removes `Bảng time study`, disables completed `.act-tile.done` cards showing elapsed time, and blinks `Gửi mẫu thử lần N` once all activities have `endAt`. `.btn-primary.blink` / `.btn-bad.blink` match button colors (`--accent` / `--bad`). `decideTrial` passes `deepMerge(co, patch)` to `transition(...,'Closed')` so QA `Pass` closes immediately and switches to `overview`. CO phase UI copy is localized to Vietnamese while keeping Lean terms (`Model`, `SOP`, `QA`, `Target`, `Internal`/`External`, `PASS`/`FAIL`).
- Pre-release UI cleanup in `index.html`: `NAV` drops `Standard Work / SOP` and `Kaizen & AI Coach` (7 items; routes remain accessible by direct URL). `Dashboard` has 1 `Tạo chuyển đổi` button, 4 KPIs, removes Pareto/Kaizen/Cảnh báo cards and unused per-tick computations, auto-hides `Trạng thái trực tiếp` when empty, adds a `Chuyển đổi đã hoàn thành` tile card, and `LiveTile` shows `Kế hoạch` / `Bắt đầu` datetime and drops `mục trọng yếu mở`. `CoList` drops `Chuyển đổi đột xuất`; `ModelLibrary` drops `Nhập danh sách mẫu`; `Reports` keeps 2 tabs (`Tổng hợp & xu hướng`, `Xuất dữ liệu`) and 4 KPIs; `Settings` keeps 6 tabs (`Người dùng`, `Nhà máy & chuyền`, `Checklist mẫu`, `Thư viện hoạt động`, `Sao lưu & dữ liệu`, `Tài khoản của tôi`). `PlanForm` removes `Site` field (2-col `Chuyền` + `Ngày/giờ dừng chuyền dự kiến`), A/B verify warning and `Rủi ro đặc biệt`; `ROLES` uses Vietnamese labels (`Tổ trưởng`, `Lean IE`, `Bảo trì`, `Thí công`). `CoDetail` adds `Đổi giờ` button for `owner`/`assigned.leader`/`leader`/`admin` (updates `plannedStart`, `shiftId`, `checklist.*.dueAt`, logs `plan.time`), renames `Thực hiện / Time study` → `Thực hiện`, limits `Sửa kế hoạch` to `Draft`, hides `Mở Quality Gate` when on `qg`, drops duplicate `Gửi mẫu thử`/`Release & đóng`, `Khoảng chờ`, `REWORK`/`HOLD`, `verify`/`Bị chặn`/`exception`, `External` tag, `Readiness theo nhóm`, and cuts `KpiGrid` to 4 items.

## Pitfalls
- **Real data leak:** `index.html` (tracked, deployed) currently has `window.SMED_SEED={...}` after `window.SMED_SEED=null;`, embedding 35 real users with PIN hashes. Run `tools/build-public.mjs` on it before committing or deploying. `.gitignore` covers `index_seed*.html`, `*.local.html`, `SMED_backup_*.json` and `.env` only.
- Script defaults point at files that no longer exist (`index_supabase.html`, `index_split.html`, `index_app.html`). Always pass `--in` or `--src` explicitly.
- `src/` and `index.html` can drift apart. Decide which one you are editing. `index_split.html` and `index_app.html` are generated, so don't hand-edit them.
- RLS is open to `anon`: the anon key in `supabase-config.js` can read and write everything. Never put the service_role key in client files.
- PostgREST max is 1000 rows (the adapter requests `.limit(5000)`). Realtime payloads are about 1 MB, so docs with many photos rely on 60 s polling.
- `index_*backup.html` and `index_edited.html` in the root are manual snapshots, not build inputs.
- **Live vs `?db=local` testing:** `?db=local` shares `localStorage` with `http://localhost:8080/index.html`, so calling `localStorage.clear()` wipes the live login session. Prefer testing against live Supabase (`mode: "cloud"`) when requested; deleting a temp CO via `smed_delete` cascades `smed_co_items` but leaves `smed_audit_entries` rows and emits `smed_events`.
- **Browser tooling:** `chrome_devtools` MCP is hardcoded to Chrome's `DevToolsActivePort` and cannot attach to Brave (`Brave-Browser\User Data\DevToolsActivePort`, port `9222`); use a direct Node CDP script (click **Allow** in Brave's prompt).
- In git-bash, native `node` doesn't resolve `/tmp`. Use `C:/...` paths for script files.
