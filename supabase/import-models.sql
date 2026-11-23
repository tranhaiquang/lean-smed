-- =====================================================================
--  SMED — Import 11 detailed models vào schema QUAN HỆ
--
--  Chạy (chọn 1):
--    A) Supabase Dashboard → SQL Editor → dán file này → Run
--    B) node supabase/import-models.mjs  (SUPABASE_ACCESS_TOKEN / SUPABASE_DB_URL)
--
--  Idempotent: 11 id cố định, chạy lại không trùng; model cũ ngoài danh
--  sách bị xoá (cascade xoá cả revision). Không đụng changeover/SOP.
-- =====================================================================

begin;

-- 1) Xoá model cũ không nằm trong 11 mã cho phép.
delete from public.smed_models
where upper(coalesce(code, '')) not in (
        'MW860 V15','MW880 V15','MW880 V16','MW880G V14 GTX',
        'MW880G V15 GTX','MWTHIER V9','MWTHIG V9 GTX','MWTTRX V2',
        'UJMP','ULDELR V3','UMDELRS V3'
      )
  and upper(coalesce(name, '')) not in (
        'MW860 V15','MW880 V15','MW880 V16','MW880G V14 GTX',
        'MW880G V15 GTX','MWTHIER V9','MWTHIG V9 GTX','MWTTRX V2',
        'UJMP','ULDELR V3','UMDELRS V3'
      );

-- 2) Ghi qua RPC — document được tách vào smed_models + smed_model_revisions.
select public.smed_set('models', 'M-IMP-01', '{"id":"M-IMP-01","code":"MW860 V15","name":"MW860 V15","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP01":{"key":"RIMP01","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-02', '{"id":"M-IMP-02","code":"MW880 V15","name":"MW880 V15","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP02":{"key":"RIMP02","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-03', '{"id":"M-IMP-03","code":"MW880 V16","name":"MW880 V16","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP03":{"key":"RIMP03","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-04', '{"id":"M-IMP-04","code":"MW880G V14 GTX","name":"MW880G V14 GTX","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP04":{"key":"RIMP04","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-05', '{"id":"M-IMP-05","code":"MW880G V15 GTX","name":"MW880G V15 GTX","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP05":{"key":"RIMP05","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-06', '{"id":"M-IMP-06","code":"MWTHIER V9","name":"MWTHIER V9","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP06":{"key":"RIMP06","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-07', '{"id":"M-IMP-07","code":"MWTHIG V9 GTX","name":"MWTHIG V9 GTX","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP07":{"key":"RIMP07","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-08', '{"id":"M-IMP-08","code":"MWTTRX V2","name":"MWTTRX V2","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP08":{"key":"RIMP08","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-09', '{"id":"M-IMP-09","code":"UJMP","name":"UJMP","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP09":{"key":"RIMP09","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-10', '{"id":"M-IMP-10","code":"ULDELR V3","name":"ULDELR V3","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP10":{"key":"RIMP10","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);
select public.smed_set('models', 'M-IMP-11', '{"id":"M-IMP-11","code":"UMDELRS V3","name":"UMDELRS V3","customer":"","article":"","status":"Active","createdAt":0,"createdBy":"U-ADMIN","revisions":{"RIMP11":{"key":"RIMP11","rev":"A","status":"Draft","ops":[],"qcPoints":[],"layout":{},"createdBy":"U-ADMIN","createdAt":0}}}'::jsonb);

commit;

-- Kiểm tra: select code, name, status from public.smed_models order by code;
