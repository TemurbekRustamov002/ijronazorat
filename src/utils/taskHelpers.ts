import {
  StaffRole,
  Task,
  TaskEventAction,
  TaskFilterState,
  TaskPriority,
  TaskStatus,
  TimestampLike,
} from '../types';

export const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Super Admin',
  admin: "Bo'lim va xodimlar admini",
  director: 'Tashkilot rahbari',
  manager: "Bo'lim rahbari / Mas'ul",
  employee: 'Xodim',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  new: 'Yangi (Qabul qilinmagan)',
  in_progress: 'Jarayonda',
  submitted: 'Tekshiruvda',
  revision_requested: 'Kamchilik bilan qaytarilgan',
  approved: 'Bajarildi (Qabul qilindi)',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Yuqori',
  medium: "O'rta",
  low: 'Oddiy',
};

export const EVENT_LABELS: Record<TaskEventAction, string> = {
  assigned: 'Topshiriq biriktirildi',
  accepted: 'Xodim topshiriqni qabul qildi',
  submitted: 'Natija tekshiruvga yuborildi',
  rejected: 'Kamchilik sababi bilan qaytarildi',
  approved: 'Natija qabul qilindi va tasdiqlandi',
  edited: "Topshiriq ma'lumotlari yangilandi",
  file_added: 'Yangi fayl yuklandi / yaratildi',
  file_edited: 'Fayl brauzerda tahrirlandi',
};

export function toDate(ts?: TimestampLike | null): Date | null {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  return null;
}

export function toMillis(ts?: TimestampLike | null): number {
  const d = toDate(ts);
  return d ? d.getTime() : 0;
}

export function formatDateTime(ts?: TimestampLike | null): string {
  const date = toDate(ts);
  if (!date) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}

export function formatShortDate(ts?: TimestampLike | null): string {
  const date = toDate(ts);
  if (!date) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}.${mm} ${hh}:${min}`;
}

export interface DeadlineMeta {
  state: 'overdue' | 'today' | 'upcoming' | 'completed_ontime' | 'completed_late';
  label: string;
  toneClass: string;
}

export function getDeadlineMeta(task: Task, nowMs = Date.now()): DeadlineMeta {
  const due = toDate(task.dueAt);
  if (!due) {
    return {
      state: 'upcoming',
      label: 'Muddat belgilanmagan',
      toneClass: 'text-slate-600 dark:text-slate-400',
    };
  }

  const dueMs = due.getTime();

  if (task.status === 'approved') {
    const approved = toDate(task.approvedAt) ?? toDate(task.submittedAt) ?? new Date(nowMs);
    if (approved.getTime() <= dueMs) {
      return {
        state: 'completed_ontime',
        label: "O'z vaqtida bajarildi",
        toneClass: 'text-emerald-700 dark:text-emerald-400',
      };
    }
    return {
      state: 'completed_late',
      label: 'Kechikib bajarildi',
      toneClass: 'text-amber-700 dark:text-amber-400',
    };
  }

  const diffMs = dueMs - nowMs;
  if (diffMs < 0) {
    const absHours = Math.ceil(Math.abs(diffMs) / (1000 * 60 * 60));
    const days = Math.floor(absHours / 24);
    const label = days >= 1 ? `${days} kun kechikdi` : `${absHours} soat kechikdi`;
    return {
      state: 'overdue',
      label: `Muddati o'tgan (${label})`,
      toneClass: 'text-red-700 dark:text-red-400 font-semibold',
    };
  }

  const hoursLeft = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hoursLeft <= 24) {
    return {
      state: 'today',
      label: hoursLeft <= 1 ? '1 soatdan kam qoldi' : `${hoursLeft} soat qoldi`,
      toneClass: 'text-amber-700 dark:text-amber-400 font-medium',
    };
  }

  const daysLeft = Math.ceil(hoursLeft / 24);
  return {
    state: 'upcoming',
    label: `${daysLeft} kun qoldi`,
    toneClass: 'text-slate-600 dark:text-slate-400',
  };
}

export function filterTasks(
  tasks: Task[] = [],
  filters?: Partial<TaskFilterState> | null,
  nowMs = Date.now()
): Task[] {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const status = filters?.status ?? 'all';
  const priority = filters?.priority ?? 'all';
  const deadline = filters?.deadline ?? 'all';
  const assigneeId = filters?.assigneeId ?? 'all';
  const departmentFilter = filters?.departmentFilter ?? 'all';
  const searchLower = (filters?.search ?? '').trim().toLowerCase();
  const fromMs = filters?.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).getTime() : null;
  const toMs = filters?.dateTo ? new Date(`${filters.dateTo}T23:59:59`).getTime() : null;

  return safeTasks.filter((task) => {
    if (!task) return false;
    if (status !== 'all' && task.status !== status) {
      return false;
    }
    if (priority !== 'all' && task.priority !== priority) {
      return false;
    }
    if (assigneeId !== 'all' && task.assigneeId !== assigneeId) {
      return false;
    }
    if (departmentFilter !== 'all') {
      const deptMatch =
        task.assigneeDepartmentId === departmentFilter ||
        task.assigneeDepartment === departmentFilter;
      if (!deptMatch) return false;
    }
    if (searchLower) {
      const haystack = [
        task.title,
        task.description,
        task.assigneeName,
        task.assignerName,
        task.assigneeDepartment,
        task.resultNote,
        task.rejectionReason,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchLower)) {
        return false;
      }
    }

    const due = toDate(task.dueAt);
    if (due) {
      const dueMs = due.getTime();
      if (fromMs !== null && dueMs < fromMs) return false;
      if (toMs !== null && dueMs > toMs) return false;

      if (deadline !== 'all') {
        const diffMs = dueMs - nowMs;
        if (deadline === 'overdue') {
          if (task.status === 'approved' || diffMs >= 0) return false;
        } else if (deadline === 'today') {
          if (task.status === 'approved' || diffMs < 0 || diffMs > 24 * 60 * 60 * 1000) return false;
        } else if (deadline === 'week') {
          if (task.status === 'approved' || diffMs < 0 || diffMs > 7 * 24 * 60 * 60 * 1000) return false;
        }
      }
    }

    return true;
  });
}
