import type { ActType, CoStatus, QaDecision, TaskStatus } from './types';

export const ROLES: Record<string, string> = {
  admin: 'System Admin',
  leader: 'Tổ trưởng',
  prod: 'Prod Supervisor',
  qa: 'QA',
  material: 'Thí công',
  ie: 'Lean IE',
  tech: 'Bảo trì',
};

export const LEGACY_ROLES: Record<string, string> = {
  lean: 'Lean Manager (cũ)',
  operator: 'Operator (cũ)',
  mgmt: 'Management (cũ)',
};

export const LOGIN_ROLE_VI: Record<string, string> = {
  admin: 'Quản trị hệ thống',
  leader: 'Tổ trưởng',
  prod: 'VSM',
  qa: 'QA (Chất lượng)',
  material: 'Thí công',
  ie: 'Lean IE',
  tech: 'Bảo trì',
  lean: 'Quản lý Lean (cũ)',
  operator: 'Công nhân (cũ)',
  mgmt: 'Ban giám đốc (cũ)',
};

export const STATUS: Record<CoStatus, { l: string; c: string; ph: number }> = {
  Draft: { l: 'Nháp', c: 'p-grey', ph: 0 },
  Planned: { l: 'Đã lập kế hoạch', c: 'p-blue', ph: 0 },
  Preparing: { l: 'Đang chuẩn bị', c: 'p-blue', ph: 0 },
  Ready: { l: 'Sẵn sàng đổi', c: 'p-amber', ph: 0 },
  InChangeover: { l: 'Đang chuyển đổi', c: 'p-red', ph: 1 },
  AwaitingQuality: { l: 'Chờ chất lượng', c: 'p-violet', ph: 2 },
  Rework: { l: 'Sửa / thử lại', c: 'p-red', ph: 2 },
  Released: { l: 'Đã cho chạy', c: 'p-green', ph: 2 },
  StableRun: { l: 'Chạy ổn định', c: 'p-green', ph: 2 },
  Closed: { l: 'Đã đóng', c: 'p-ink', ph: 2 },
  Cancelled: { l: 'Đã hủy', c: 'p-grey', ph: -1 },
};

export const PHASES = ['Chuẩn bị', 'Thực hiện', 'Kiểm tra đôi đầu'] as const;

export const ACTIVE_STATUSES: CoStatus[] = [
  'Planned',
  'Preparing',
  'Ready',
  'InChangeover',
  'AwaitingQuality',
  'Rework',
  'Released',
  'StableRun',
];

export const ACT_TYPES: Record<ActType, { l: string; c: string; col: string }> = {
  External: { l: 'External', c: 't-ext', col: 'var(--c-ext)' },
  Internal: { l: 'Internal', c: 't-int', col: 'var(--c-int)' },
  Waiting: { l: 'Chờ', c: 't-wait', col: 'var(--c-wait)' },
  Quality: { l: 'Kiểm tra QA', c: 't-qa', col: 'var(--c-qa)' },
  Rampup: { l: 'Ramp-up', c: 't-ramp', col: 'var(--c-ramp)' },
};

export const TASK_STATUS: Record<TaskStatus, { l: string; c: string }> = {
  NotStarted: { l: 'Chưa bắt đầu', c: 'p-grey' },
  InProgress: { l: 'Đang làm', c: 'p-blue' },
  Done: { l: 'Hoàn thành', c: 'p-green' },
  Blocked: { l: 'Bị chặn', c: 'p-red' },
  NA: { l: 'N/A', c: 'p-grey' },
};

export const CATEGORIES = ['Material', 'Machine', 'Tooling', 'People', 'Documents', 'Quality', 'Layout'] as const;

export const CAT_VN: Record<string, string> = {
  Material: 'Vật tư',
  Machine: 'Máy',
  Tooling: 'Tooling/cữ gá',
  People: 'Nhân lực',
  Documents: 'Tài liệu',
  Quality: 'Chất lượng',
  Layout: 'Layout',
};

export const QA_DECISIONS: Record<QaDecision, string> = {
  Pass: 'p-green',
  Fail: 'p-red',
  Rework: 'p-amber',
  Hold: 'p-violet',
};

export const KZ_STATUS: Record<string, { l: string; c: string }> = {
  Open: { l: 'Mở', c: 'p-blue' },
  InProgress: { l: 'Đang thực hiện', c: 'p-amber' },
  Done: { l: 'Chờ xác minh', c: 'p-violet' },
  Verified: { l: 'Đã xác minh', c: 'p-green' },
  Cancelled: { l: 'Hủy', c: 'p-grey' },
};

export const PERMS: Record<string, string[]> = {
  'co.create': ['admin', 'prod', 'ie'],
  'co.plan': ['admin', 'prod', 'ie'],
  'co.unplanned': ['admin', 'prod', 'leader'],
  'co.ready': ['admin', 'prod', 'leader'],
  'co.execute': ['admin', 'prod', 'leader', 'ie', 'tech'],
  'co.close': ['admin', 'prod', 'ie'],
  'co.cancel': ['admin', 'prod'],
  'target.override': ['admin', 'prod', 'ie'],
  'checklist.edit': ['admin', 'prod', 'leader', 'ie'],
  'checklist.update': ['admin', 'prod', 'leader', 'ie', 'tech', 'qa', 'material'],
  'checklist.verify': ['admin', 'prod', 'leader', 'ie'],
  'na.approve': ['admin', 'prod'],
  'exception.approve': ['admin', 'prod'],
  'comparison.edit': ['admin', 'prod', 'ie', 'tech', 'qa'],
  'time.edit': ['admin', 'prod', 'ie'],
  'time.edit.closed': ['admin', 'prod'],
  'qa.decide': ['admin', 'qa'],
  release: ['admin', 'prod', 'qa'],
  'rampup.record': ['admin', 'prod', 'leader', 'ie'],
  'stable.confirm': ['admin', 'prod', 'ie'],
  'model.edit': ['admin', 'ie', 'tech'],
  'model.approve': ['admin', 'ie', 'prod'],
  'sop.edit': ['admin', 'ie', 'tech'],
  'sop.approve': ['admin', 'ie', 'prod'],
  'kaizen.create': ['admin', 'prod', 'ie', 'leader', 'tech', 'qa', 'material'],
  'kaizen.verify': ['admin', 'prod', 'ie'],
  'ai.review': ['admin', 'ie', 'prod'],
  'ai.approve': ['admin', 'ie', 'prod'],
  reports: ['admin', 'prod', 'ie', 'leader', 'qa', 'tech', 'material'],
  export: ['admin', 'prod', 'ie', 'leader', 'qa'],
  'config.lean': ['admin', 'ie', 'prod'],
  'config.system': ['admin'],
  backup: ['admin'],
};

export const NAV = [
  { href: '/', label: 'Tổng quan', icon: 'home' },
  { href: '/changeovers', label: 'Chuyển đổi', icon: 'repeat' },
  { href: '/prep', label: 'Chuẩn bị', icon: 'checkSquare' },
  { href: '/quality', label: 'Kiểm tra đôi đầu', icon: 'shield' },
  { href: '/models', label: 'Thư viện Model', icon: 'layers' },
  { href: '/reports', label: 'Báo cáo', icon: 'barChart' },
  { href: '/admin', label: 'Cài đặt', icon: 'settings' },
] as const;

export const DEFAULT_UNPLANNED_REASONS = [
  { code: 'UNP01', reason: 'Khách hàng đổi kế hoạch giao gấp' },
  { code: 'UNP02', reason: 'Thiếu vật tư / bán thành phẩm' },
  { code: 'UNP03', reason: 'Sự cố máy / thiết bị' },
  { code: 'UNP04', reason: 'Chất lượng lô hàng trước có vấn đề' },
  { code: 'UNP05', reason: 'Điều chỉnh cân bằng chuyền' },
  { code: 'UNP06', reason: 'Lý do khác (ghi chú rõ)' },
];
