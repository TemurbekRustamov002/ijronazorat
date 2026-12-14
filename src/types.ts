export type TimestampLike = number | string | { toDate?: () => Date };

export type StaffRole = 'super_admin' | 'admin' | 'director' | 'manager' | 'employee';

export type TaskStatus =
  | 'new'
  | 'in_progress'
  | 'submitted'
  | 'revision_requested'
  | 'approved';

export type TaskPriority = 'low' | 'medium' | 'high';

export type TaskEventAction =
  | 'assigned'
  | 'accepted'
  | 'submitted'
  | 'rejected'
  | 'approved'
  | 'edited'
  | 'file_added'
  | 'file_edited';

export type FileCategory = 'attachment' | 'result';

export type FileEditorKind = 'document' | 'spreadsheet' | 'text' | 'pdf' | 'image';

export type DeadlineFilter = 'all' | 'overdue' | 'today' | 'week';

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_MIN: 3,
  USERNAME_MAX: 60,
  USERNAME_PATTERN: /^[a-zA-Z0-9._-]+$/,
  PASSWORD_MIN: 4,
  PASSWORD_MAX: 128,
  DEPT_NAME_MAX: 100,
  DEPT_DESC_MAX: 500,
  DISPLAY_NAME_MAX: 120,
  DEPARTMENT_MAX: 100,
  POSITION_MAX: 100,
  EMAIL_MAX: 254,
  PHONE_MAX: 40,
  TASK_TITLE_MAX: 160,
  TASK_DESC_MAX: 3000,
  RESULT_NOTE_MAX: 3000,
  RESULT_LINK_MAX: 500,
  REJECTION_REASON_MAX: 2000,
  REVIEW_NOTE_MAX: 2000,
  EVENT_NOTE_MAX: 2000,
  FILE_NAME_MAX: 180,
  FILE_MIME_MAX: 120,
  FILE_TEXT_MAX: 2 * 1024 * 1024,
  FILE_BASE64_MAX: 28 * 1024 * 1024,
  MAX_UPLOAD_BYTES: 20 * 1024 * 1024,
  FILE_TTL_DAYS: 5,
  FILE_TTL_MS: 5 * 24 * 60 * 60 * 1000,
} as const;

export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'rovodevai@gmail.com';

export interface Department {
  id: string;
  name: string;
  description: string;
  headId: string;
  headName: string;
  active: boolean;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface StaffMember {
  uid: string;
  username: string;
  displayName: string;
  role: StaffRole;
  departmentId?: string;
  department: string;
  position: string;
  phone?: string;
  active: boolean;
  pendingActivation?: boolean;
  inviteId?: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface StaffInvite {
  emailHash: string;
  email: string;
  staffUid: string;
  createdById: string;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  assignerId: string;
  assignerName: string;
  assigneeId: string;
  assigneeName: string;
  assigneeDepartmentId?: string;
  assigneeDepartment: string;
  dueAt: TimestampLike;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
  acknowledgedAt?: TimestampLike;
  submittedAt?: TimestampLike;
  reviewedAt?: TimestampLike;
  approvedAt?: TimestampLike;
  resultNote: string;
  resultLink: string;
  rejectionReason: string;
  reviewNote: string;
  revisionCount: number;
}

export interface TaskEvent {
  id: string;
  taskId: string;
  actorId: string;
  actorName: string;
  action: TaskEventAction;
  note: string;
  createdAt: TimestampLike;
}

export interface TaskFile {
  id: string;
  taskId: string;
  name: string;
  mimeType: string;
  category: FileCategory;
  editorKind: FileEditorKind;
  textContent: string;
  dataBase64: string;
  sizeBytes: number;
  version: number;
  uploadedById: string;
  uploadedByName: string;
  lastEditedById: string;
  lastEditedByName: string;
  expiresAt?: number;
  telegramArchived?: boolean;
  telegramMessageId?: number;
  telegramFileId?: string;
  telegramError?: string;
  hasBinaryContent?: boolean;
  createdAt: TimestampLike;
  updatedAt: TimestampLike;
}

export interface TaskFilterState {
  search: string;
  status: 'all' | TaskStatus;
  priority: 'all' | TaskPriority;
  deadline: DeadlineFilter;
  assigneeId: string;
  departmentFilter: string;
  dateFrom: string;
  dateTo: string;
}

export type TelegramProfileStatus = 'connected' | 'warning' | 'error' | 'unchecked';

export interface TelegramProfileSummary {
  id: string;
  label: string;
  tokenPreview: string;
  hasToken: boolean;
  botId?: number;
  botUsername?: string;
  botName?: string;
  channelId: string;
  channelTitle?: string;
  channelUsername?: string;
  channelType?: string;
  isAdminInChannel?: boolean;
  canPostMessages?: boolean;
  lastStatus: TelegramProfileStatus;
  lastError?: string;
  lastCheckedAt?: number;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TelegramSettings {
  enabled: boolean;
  autoSendFiles: boolean;
  autoRetryPending: boolean;
}

export interface TelegramLogEntry {
  id: string;
  kind: 'file' | 'task_event' | 'test' | 'health_check';
  status: 'success' | 'error';
  title: string;
  detail: string;
  actorName: string;
  channelId: string;
  botUsername?: string;
  telegramMessageId?: number;
  error?: string;
  createdAt: number;
}

export interface TelegramStats {
  totalActiveFiles: number;
  archivedFiles: number;
  pendingFiles: number;
  failedFiles: number;
  totalLogs: number;
  sentMessagesCount: number;
  errorCount: number;
}

export interface TelegramStatusResponse {
  settings: TelegramSettings;
  activeSource: 'profile' | 'env' | 'none';
  activeProfileId: string | null;
  activeLabel: string;
  activeChannelId: string;
  activeBotUsername: string;
  configured: boolean;
  envConfigured: boolean;
  envChannelId: string;
  envTokenPreview: string;
  profiles: TelegramProfileSummary[];
  stats: TelegramStats;
  logs: TelegramLogEntry[];
}

