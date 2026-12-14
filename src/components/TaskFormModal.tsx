import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, Paperclip, Trash2, Upload, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  Department,
  StaffMember,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types';
import { ROLE_LABELS, STATUS_LABELS, toDate } from '../utils/taskHelpers';
import { formatBytes, validateUploadFileSize } from '../utils/fileCodec';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: StaffMember;
  staffList: StaffMember[];
  departments: Department[];
  editingTask?: Task | null;
  onCreateTask: (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    dueDate: Date;
    assignee: StaffMember;
    attachments?: File[];
  }) => Promise<void>;
  onUpdateTask: (
    task: Task,
    payload: {
      title: string;
      description: string;
      priority: TaskPriority;
      dueDate: Date;
      assignee?: StaffMember;
      status?: TaskStatus;
    }
  ) => Promise<void>;
}

function getDefaultDueInput(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setHours(18, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function toInputDateTime(date: Date | null): string {
  if (!date) return getDefaultDueInput();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  open,
  onClose,
  currentUser,
  staffList,
  departments,
  editingTask,
  onCreateTask,
  onUpdateTask,
}) => {
  const activeStaff = staffList.filter((s) => s.active);
  const isSuperAdmin = currentUser.role === 'super_admin';
  const isDirector = currentUser.role === 'director' || isSuperAdmin;

  const [deptFilter, setDeptFilter] = useState('all');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('new');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueAtInput, setDueAtInput] = useState(getDefaultDueInput());
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleStaff =
    deptFilter === 'all'
      ? activeStaff
      : activeStaff.filter(
          (s) => s.departmentId === deptFilter || s.department === deptFilter
        );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDeptFilter('all');
    setQueuedFiles([]);
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setAssigneeId(editingTask.assigneeId);
      setDueAtInput(toInputDateTime(toDate(editingTask.dueAt)));
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setStatus('new');
      setDueAtInput(getDefaultDueInput());
      const defaultEmployee =
        activeStaff.find((s) => s.role === 'employee' && s.uid !== currentUser.uid) ??
        activeStaff.find((s) => s.uid !== currentUser.uid) ??
        activeStaff[0];
      setAssigneeId(defaultEmployee?.uid ?? '');
    }
  }, [open, editingTask]);

  if (!open) return null;

  const handleQueueFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;
    setError(null);
    try {
      for (const f of picked) {
        validateUploadFileSize(f);
      }
      setQueuedFiles((prev) => [...prev, ...picked]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylni tanlashda xatolik.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Topshiriq sarlavhasini kiriting.');
      return;
    }
    const parsedDue = new Date(dueAtInput);
    if (Number.isNaN(parsedDue.getTime())) {
      setError("To'g'ri muddat va vaqtni tanlang.");
      return;
    }

    setSubmitting(true);
    try {
      const selectedAssignee = activeStaff.find((s) => s.uid === assigneeId);
      if (editingTask) {
        await onUpdateTask(editingTask, {
          title,
          description,
          priority,
          dueDate: parsedDue,
          assignee: isDirector ? selectedAssignee : undefined,
          status: isSuperAdmin ? status : undefined,
        });
      } else {
        if (!selectedAssignee) {
          setError('Topshiriq biriktiriladigan xodimni tanlang.');
          setSubmitting(false);
          return;
        }
        await onCreateTask({
          title,
          description,
          priority,
          dueDate: parsedDue,
          assignee: selectedAssignee,
          attachments: queuedFiles,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editingTask ? 'Topshiriqni tahrirlash' : 'Yangi topshiriq biriktirish'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {(!editingTask || isDirector) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {departments.length > 0 && (
                <div>
                  <label
                    htmlFor="task-dept-filter"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Bo'lim bo'yicha saralash
                  </label>
                  <select
                    id="task-dept-filter"
                    value={deptFilter}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      setDeptFilter(nextDept);
                      const firstMatch =
                        nextDept === 'all'
                          ? activeStaff[0]
                          : activeStaff.find(
                              (s) => s.departmentId === nextDept || s.department === nextDept
                            );
                      if (firstMatch) setAssigneeId(firstMatch.uid);
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="all">Barcha bo'limlar</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={departments.length === 0 ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="task-assignee"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Mas'ul xodim (Ijrochi)
                </label>
                {visibleStaff.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                    Ushbu bo'limda faol xodim topilmadi.
                  </div>
                ) : (
                  <select
                    id="task-assignee"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  >
                    {visibleStaff.map((staff) => (
                      <option key={staff.uid} value={staff.uid}>
                        {staff.displayName} — {ROLE_LABELS[staff.role]}
                        {staff.department ? ` (${staff.department})` : ''}
                        {staff.uid === currentUser.uid ? " [O'zim]" : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Topshiriq sarlavhasi
            </label>
            <input
              id="task-title"
              type="text"
              value={title}
              maxLength={BLUEPRINT_LIMITS.TASK_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: IV chorak moliyaviy hisobotini tayyorlash"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
          </div>

          <div>
            <label
              htmlFor="task-desc"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Batafsil ko'rsatma va kutilayotgan natija
            </label>
            <textarea
              id="task-desc"
              rows={4}
              value={description}
              maxLength={BLUEPRINT_LIMITS.TASK_DESC_MAX}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Topshiriq shartlari, kerakli hujjatlar va topshirish talablarini yozing..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Muhimlik darajasi
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl">
                {(
                  [
                    { id: 'low', label: 'Oddiy' },
                    { id: 'medium', label: "O'rta" },
                    { id: 'high', label: 'Yuqori' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPriority(item.id)}
                    className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      priority === item.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="task-due"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <CalendarClock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Bajarish muddati (Deadline)</span>
              </label>
              <input
                id="task-due"
                type="datetime-local"
                value={dueAtInput}
                onChange={(e) => setDueAtInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>
          </div>

          {editingTask && isSuperAdmin && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Topshiriq holati (Super Admin nazorati)
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!editingTask && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                  <span>Topshiriq fayllari (ixtiyoriy · maks. 20 MB · 5 kun saqlanadi)</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".docx,.doc,.xlsx,.xls,.csv,.pdf,.txt,.md,.json,.png,.jpg,.jpeg,.webp"
                  onChange={handleQueueFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Fayl tanlash</span>
                </button>
              </div>
              {queuedFiles.length > 0 && (
                <ul className="space-y-1.5">
                  {queuedFiles.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {f.name}{' '}
                        <span className="text-slate-400 tabular-nums">
                          ({formatBytes(f.size)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Olib tashlash"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={submitting || (!editingTask && visibleStaff.length === 0)}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting
                ? 'Saqlanmoqda...'
                : editingTask
                ? "O'zgarishlarni saqlash"
                : 'Topshiriqni biriktirish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
