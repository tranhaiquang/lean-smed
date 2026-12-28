export type RoleKey = 'admin' | 'leader' | 'prod' | 'qa' | 'material' | 'ie' | 'tech' | string;

export type CoStatus =
  | 'Draft'
  | 'Planned'
  | 'Preparing'
  | 'Ready'
  | 'InChangeover'
  | 'AwaitingQuality'
  | 'Rework'
  | 'Released'
  | 'StableRun'
  | 'Closed'
  | 'Cancelled';

export type TaskStatus = 'NotStarted' | 'InProgress' | 'Done' | 'Blocked' | 'NA';
export type ActType = 'External' | 'Internal' | 'Waiting' | 'Quality' | 'Rampup';
export type QaDecision = 'Pass' | 'Fail' | 'Rework' | 'Hold';

export interface User {
  id: string;
  name: string;
  code?: string;
  role: RoleKey;
  lines?: string[];
  pinHash?: string;
  active?: boolean;
  email?: string;
  phone?: string;
}

export interface Line {
  id: string;
  name: string;
  building?: string;
  status?: string;
  targetMin?: number;
  shiftIds?: string[];
}

export interface Shift {
  id: string;
  name: string;
  start: string;
  end: string;
}

export interface DelayCode {
  code: string;
  reason: string;
  category?: string;
}

export interface DefectCode {
  code: string;
  name: string;
  severity?: string;
}

export interface UnplannedReason {
  code: string;
  reason: string;
}

export interface ActivityLibItem {
  id: string;
  name: string;
  type: ActType;
  stdMin?: number | null;
}

export interface ChecklistTemplateItem {
  id: string;
  desc: string;
  cat: string;
  type?: string;
  ownerRole: RoleKey;
  critical?: boolean;
  acceptance?: string;
  offsetMin?: number;
}

export interface SiteConfig {
  name?: string;
  code?: string;
}

export interface AlertConfig {
  prepWarnMin?: number;
  warnTargetPct?: number;
  overTargetPct?: number;
  maxTrials?: number;
  qaWaitMin?: number;
}

export interface KpiConfig {
  endEvent?: 'qaPass' | 'release';
}

export interface StandardRef {
  id: string;
  rev: string;
  status?: string;
  effectiveFrom?: string;
  defaultTargetMin?: number;
  baselineMin?: number;
  pairs?: Record<string, number>;
}

export interface AppConfig {
  coNotifications?: Record<string, boolean>;
  site?: SiteConfig;
  lines?: Line[];
  users?: User[];
  shifts?: Shift[];
  delayCodes?: DelayCode[];
  defectCodes?: DefectCode[];
  unplannedReasons?: UnplannedReason[];
  activityLibrary?: ActivityLibItem[];
  checklistTemplate?: ChecklistTemplateItem[];
  standards?: StandardRef[];
  permMatrix?: Record<string, string[]>;
  alerts?: AlertConfig & { default?: AlertConfig; byLine?: Record<string, AlertConfig>; [key: string]: unknown };
  kpi?: KpiConfig;
  stable?: Record<string, { targetPct?: number; maxDefectPct?: number; consecutive?: number }>;
  [k: string]: unknown;
}

export interface ChecklistTask {
  id: string;
  order?: number;
  desc: string;
  cat: string;
  type?: string;
  ownerRole: RoleKey;
  ownerUser?: string | null;
  critical?: boolean;
  acceptance?: string;
  dueAt?: number | null;
  status: TaskStatus;
  completedAt?: number | null;
  completedBy?: string | null;
  verifiedAt?: number | null;
  verifiedBy?: string | null;
  durationMs?: number | null;
  blockReason?: string | null;
  blockCode?: string | null;
  naReason?: string | null;
  naRequestedBy?: string | null;
  naApprovedBy?: string | null;
  evidence?: string | null;
  photos?: string[];
  source?: string;
  cmpKey?: string;
  cmpRowId?: string;
  deleted?: boolean;
}

export interface Activity {
  id: string;
  seq?: number;
  libId?: string;
  name: string;
  type: ActType;
  stdMin?: number | null;
  startAt: number;
  endAt?: number | null;
  startBy?: string;
  endBy?: string;
  team?: string;
  group?: string;
  delayCode?: string | null;
  downtime?: boolean;
  auto?: boolean;
  temp?: boolean;
  tempReason?: string | null;
  comment?: string;
  deleted?: boolean;
}

export interface TrialDefect {
  id: string;
  code: string;
  severity?: string;
  location?: string;
  qty: number;
  note?: string;
}

export interface TrialCorrection {
  id: string;
  action: string;
  by: string;
  at: number;
}

export interface Trial {
  id: string;
  seq: number;
  sentAt: number;
  sentBy: string;
  checks?: Record<string, string>;
  defects?: Record<string, TrialDefect>;
  corrections?: Record<string, TrialCorrection>;
  decision?: QaDecision | null;
  note?: string;
  decidedBy?: string;
  decidedAt?: number;
  qaActId?: string;
  deleted?: boolean;
}

export interface AuditEntry {
  id: string;
  at: number;
  by?: string;
  byName?: string;
  role?: string;
  action: string;
  entity?: string;
  field?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  deleted?: boolean;
}

export interface ApprovalRecord {
  id: string;
  at: number;
  by?: string;
  byName?: string;
  role?: string;
  action: string;
  note?: string;
}

export interface Attachment {
  id: string;
  type: 'photo' | 'note';
  data?: string | null;
  caption?: string;
  by: string;
  at: number;
  deleted?: boolean;
}

export interface RampEntry {
  id: string;
  at: number;
  target: number;
  actual: number;
  defects: number;
  rework: number;
  by: string;
  note?: string;
  deleted?: boolean;
}

export interface CoEvents {
  plannedAt?: number;
  prepStartAt?: number;
  readyAt?: number;
  lineStopAt?: number;
  firstTrialAt?: number;
  firstPairApprovedAt?: number;
  releasedAt?: number;
  firstGoodAt?: number;
  stableAt?: number;
  closedAt?: number;
  cancelledAt?: number;
}

export interface Changeover {
  id: string;
  lineId: string;
  shiftId?: string;
  coType?: 'planned' | 'unplanned';
  unplanned?: { code?: string; note?: string };
  plannedStart?: number;
  modelA: string;
  modelB: string;
  reSetup?: boolean;
  owner: string;
  assigned?: Record<string, string>;
  targetMin?: number | null;
  baselineMin?: number | null;
  targetOverride?: { reason?: string; by?: string; at?: number } | null;
  standardRef?: { id: string; rev: string } | null;
  refs?: {
    modelA?: { id: string; rev: string; revKey?: string };
    modelB?: { id: string; rev: string; revKey?: string };
    sop?: { id: string; rev: string; revKey?: string };
  };
  orderRef?: string;
  qty?: number;
  notes?: string;
  status: CoStatus;
  statusAt?: number;
  hold?: boolean;
  escalated?: { at: number; reason: string } | null;
  exception?: { reason: string; requestedBy: string; requestedAt: number; approvedBy?: string | null; approvedAt?: number } | null;
  cancel?: { reason?: string; by?: string; at?: number } | null;
  stableOverride?: { reason?: string; by?: string; at?: number } | null;
  events?: CoEvents;
  checklist?: Record<string, ChecklistTask>;
  activities?: Record<string, Activity>;
  trials?: Record<string, Trial>;
  rampup?: Record<string, RampEntry>;
  attachments?: Record<string, Attachment>;
  approvals?: Record<string, ApprovalRecord>;
  audit?: Record<string, AuditEntry>;
  comparison?: { generatedAt?: number; rows?: Record<string, Record<string, unknown>> };
  review?: { closedBy?: string; closedAt?: number; editedAfterClose?: boolean; kpiSnapshot?: Record<string, unknown>; summary?: string };
  isDemo?: boolean;
  createdBy?: string;
  createdAt?: number;
  updatedAt?: number;
  deleted?: boolean;
}

export interface ModelQcPoint {
  id: string;
  name: string;
  spec?: string;
  method?: string;
  critical?: boolean;
}

export interface ModelRoutingOp {
  seq?: number;
  op: string;
  machine?: string;
  tooling?: string;
  needle?: string;
  thread?: string;
  spi?: string;
}

export interface ModelRevision {
  key: string;
  rev: string;
  status: 'Draft' | 'Approved' | 'Superseded';
  effectiveFrom?: string;
  routing?: ModelRoutingOp[];
  qcPoints?: ModelQcPoint[];
}

export interface Model {
  id: string;
  code: string;
  name: string;
  customer?: string;
  category?: string;
  status?: 'Active' | 'Inactive';
  isDemo?: boolean;
  revisions?: Record<string, ModelRevision>;
}

export interface SopStep {
  text: string;
  type?: ActType;
  stdMin?: number | null;
}

export interface SopRevision {
  key: string;
  rev: string;
  status: 'Draft' | 'Approved' | 'Superseded';
  effectiveFrom?: string;
  reviewDate?: string;
  steps?: SopStep[];
}

export interface Sop {
  id: string;
  code: string;
  title: string;
  status?: 'Active' | 'Archived';
  models?: string[];
  revisions?: Record<string, SopRevision>;
}

export interface Kaizen {
  id: string;
  title: string;
  description?: string;
  status: 'Open' | 'InProgress' | 'Done' | 'Verified' | 'Cancelled';
  source?: 'manual' | 'ai';
  aiStatus?: string;
  lineId?: string;
  delayCode?: string;
  owner?: string;
  due?: string;
  expectedSavingMin?: number;
  actualSavingMin?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface StoreData {
  changeovers: Record<string, Changeover>;
  models: Record<string, Model>;
  sops: Record<string, Sop>;
  kaizen: Record<string, Kaizen>;
  auditlog: Record<string, { entries?: Record<string, AuditEntry> }>;
}

export interface DialogField {
  k: string;
  label: string;
  type?: 'text' | 'textarea' | 'select' | 'number' | 'password';
  required?: boolean;
  value?: string;
  placeholder?: string;
  options?: { v: string; l: string }[];
}

export interface DialogOpts {
  title: string;
  body?: string;
  okText?: string;
  cancelText?: string;
  danger?: boolean;
  fields?: DialogField[];
}

export interface CoKpi {
  internalMs: number;
  downtimeMs: number;
  laborMs: number;
  waitingMs: number;
  targetMs: number | null;
  varianceMs: number | null;
  met: boolean | null;
  running: boolean;
  end: number | null;
  prepPct: number | null;
  prepCritPct: number | null;
  prepNonPct: number | null;
  prepDoneNow: number | null;
  tasksTotal: number;
  critOpen: number;
  blocked: number;
  firstPass: boolean | null;
  trialsCount: number;
  rampMs: number;
  rampLoss: number;
  delayMs: Record<string, number>;
}
