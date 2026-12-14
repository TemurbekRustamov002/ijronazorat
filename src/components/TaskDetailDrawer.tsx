import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, StaffMember, Task, TaskEvent, TaskFile } from '../types';
import { fetchTaskEvents } from '../services/taskService';
import {
  EVENT_LABELS,
  formatDateTime,
  getDeadlineMeta,
} from '../utils/taskHelpers';
import { PriorityLabel, StatusLabel } from './StatusText';
import { TaskFilesSection } from './TaskFilesSection';

interface TaskDetailDrawerProps {
  task: Task | null;
  currentUser: StaffMember;
  filesRefreshTrigger?: number;
  telegramConfigured?: boolean;
  onClose: () => void;
  onAcknowledge: (task: Task) => Promise<void>;
  onSubmitResult: (task: Task, resultNote: string, resultLink: string) => Promise<void>;
  onApprove: (task: Task, reviewNote: string) => Promise<void>;
  onReject: (task: Task, reason: string) => Promise<void>;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => Promise<void>;
  onOpenFile: (file: TaskFile, canEdit: boolean) => void;
  onNotify?: (message: string) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  currentUser,
  filesRefreshTrigger = 0,
  telegramConfigured = false,
  onClose,
  onAcknowledge,
  onSubmitResult,
  onApprove,
  onReject,
  onEdit,
  onDelete,
  onOpenFile,
  onNotify,
}) => {
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [resultNote, setResultNote] = useState('');
  const [resultLink, setResultLink] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async (taskId: string) => {
    setEventsLoading(true);
    try {
      const list = await fetchTaskEvents(taskId);
      setEvents(list);
    } catch {
      setEvents([]);
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!task) return;
    setResultNote(task.resultNote || '');
    setResultLink(task.resultLink || '');
    setReviewNote('');
    setRejectionReason('');
    setShowRejectBox(false);
    setConfirmDelete(false);
    setError(null);
    loadEvents(task.id);
  }, [task?.id, task?.updatedAt, filesRefreshTrigger, loadEvents]);

  if (!task) return null;

  const isAssignee = task.assigneeId === currentUser.uid;
  const isSuperAdmin = currentUser.role === 'super_admin';
  const isDirector = currentUser.role === 'director' || isSuperAdmin;
  const isSupervisorForTask =
    isDirector || (currentUser.role === 'manager' && task.assignerId === currentUser.uid);

  const deadlineMeta = getDeadlineMeta(task);

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await loadEvents(task.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Amalni bajarishda xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-950/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-none sm:border-l border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] sm:max-h-full flex flex-col overflow-hidden"
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusLabel status={task.status} />
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <PriorityLabel
                priority={task.priority}
                blink={task.status === 'new' || task.status === 'revision_requested'}
              />
              {task.revisionCount > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-red-700 dark:text-red-400 tabular-nums">
                    {task.revisionCount} marta qaytarilgan
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-100 dark:border-slate-800 text-xs sm:text-sm">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                Mas'ul xodim (Ijrochi)
              </div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {task.assigneeName}
              </div>
              {task.assigneeDepartment && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {task.assigneeDepartment}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                Topshiriq beruvchi
              </div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {task.assignerName}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                Bajarish muddati
              </div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatDateTime(task.dueAt)}
              </div>
              <div className={`text-xs mt-0.5 ${deadlineMeta.toneClass}`}>
                {deadlineMeta.label}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                Qabul qilingan vaqti
              </div>
              <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {task.acknowledgedAt ? (
                  formatDateTime(task.acknowledgedAt)
                ) : (
                  <span className="text-blue-700 dark:text-blue-400 font-medium font-sans">
                    Hali qabul qilinmagan
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Topshiriq tavsifi va talablar
            </h3>
            <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {task.description || "Qo'shimcha izoh kiritilmagan."}
            </p>
          </div>

          {/* Rejection notice if returned */}
          {task.status === 'revision_requested' && task.rejectionReason && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-800 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Kamchilik sababi (Topshiriq qaytarilgan)</span>
              </div>
              <p className="text-sm text-red-900 dark:text-red-200 whitespace-pre-wrap">
                {task.rejectionReason}
              </p>
            </div>
          )}

          {/* Approval notice if approved */}
          {task.status === 'approved' && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Topshiriq qabul qilindi ({formatDateTime(task.approvedAt)})</span>
              </div>
              {task.reviewNote && (
                <p className="text-sm text-emerald-900 dark:text-emerald-200 whitespace-pre-wrap">
                  Rahbar izohi: {task.reviewNote}
                </p>
              )}
            </div>
          )}

          {/* Submitted result view */}
          {(task.resultNote || task.resultLink) &&
            (task.status === 'submitted' ||
              task.status === 'approved' ||
              (!isAssignee && task.resultNote)) && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Xodim yuborgan natija
                  </span>
                  {task.submittedAt && (
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDateTime(task.submittedAt)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                  {task.resultNote}
                </p>
                {task.resultLink && (
                  <div className="pt-1">
                    {isSafeHttpUrl(task.resultLink) ? (
                      <a
                        href={task.resultLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{task.resultLink}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-slate-600 dark:text-slate-400 break-all">
                        Havola / Manba: {task.resultLink}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* Task Attachments & Employee Result Files */}
          <TaskFilesSection
            task={task}
            currentUser={currentUser}
            refreshTrigger={filesRefreshTrigger}
            telegramConfigured={telegramConfigured}
            onOpenFile={onOpenFile}
            onNotify={onNotify}
            onFilesChanged={() => loadEvents(task.id)}
          />

          {/* Action Block 1: Employee Acknowledge New Task */}
          {isAssignee && task.status === 'new' && (
            <div className="rounded-2xl border-2 border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Topshiriqni qabul qilib oling
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Ushbu topshiriq hali ijroga qabul qilinmagan. Tanishib chiqqaningizdan so'ng
                ishni boshlash uchun tasdiqlang.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => onAcknowledge(task))}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{busy ? 'Tasdiqlanmoqda...' : 'Qabul qildim — Ishga kirishish'}</span>
              </button>
            </div>
          )}

          {/* Action Block 2: Employee Submit Work */}
          {isAssignee &&
            (task.status === 'in_progress' || task.status === 'revision_requested') && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {task.status === 'revision_requested'
                    ? 'Kamchilikni tuzatib qayta topshirish'
                    : 'Bajarilgan natijani topshirish'}
                </h3>
                <div>
                  <label
                    htmlFor="result-note"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Bajarilgan ish hisoboti / natija izohi
                  </label>
                  <textarea
                    id="result-note"
                    rows={3}
                    maxLength={BLUEPRINT_LIMITS.RESULT_NOTE_MAX}
                    value={resultNote}
                    onChange={(e) => setResultNote(e.target.value)}
                    placeholder="Nimalar bajarilgani va asosiy natijalarni yozing..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="result-link"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Hujjat yoki fayl havolasi (ixtiyoriy)
                  </label>
                  <input
                    id="result-link"
                    type="url"
                    maxLength={BLUEPRINT_LIMITS.RESULT_LINK_MAX}
                    value={resultLink}
                    onChange={(e) => setResultLink(e.target.value)}
                    placeholder="https://docs.google.com/..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction(() => onSubmitResult(task, resultNote, resultLink))}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{busy ? 'Yuborilmoqda...' : 'Natijani tekshiruvga yuborish'}</span>
                </button>
              </div>
            )}

          {/* Action Block 3: Supervisor Review Submitted Work */}
          {isSupervisorForTask && task.status === 'submitted' && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/25 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Topshiriq natijasini ko'rib chiqish
              </h3>

              {!showRejectBox ? (
                <>
                  <div>
                    <label
                      htmlFor="review-note"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Rahbar izohi (ixtiyoriy)
                    </label>
                    <input
                      id="review-note"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.REVIEW_NOTE_MAX}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Qabul qilish izohi (masalan: Yaxshi bajarildi)"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(() => onApprove(task, reviewNote))}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Qabul qilish</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowRejectBox(true)}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Kamchilik bilan rad etish</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="reject-reason"
                      className="block text-xs font-semibold text-red-800 dark:text-red-300 mb-1"
                    >
                      Kamchilik sababini aniq yozing (majburiy)
                    </label>
                    <textarea
                      id="reject-reason"
                      rows={3}
                      maxLength={BLUEPRINT_LIMITS.REJECTION_REASON_MAX}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Qaysi bandlarda kamchilik bor va nimalarni to'g'rilash kerak?"
                      className="w-full rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction(() => onReject(task, rejectionReason))}
                      className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60"
                    >
                      {busy ? 'Yuborilmoqda...' : 'Rad etish va qaytarish'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowRejectBox(false)}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Orqaga
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Supervisor management controls */}
          {isSupervisorForTask && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {(task.status !== 'approved' || isSuperAdmin) && (
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Topshiriqni tahrirlash</span>
                </button>
              )}

              {isDirector && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>O'chirish</span>
                </button>
              )}

              {isDirector && confirmDelete && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        await onDelete(task.id);
                        onClose();
                      })
                    }
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                  >
                    Ha, o'chirilsin
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Bekor
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Audit Timeline */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              Topshiriq harakatlar tarixi
            </h3>
            {eventsLoading && events.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Harakatlar tarixi yuklanmoqda...
              </p>
            ) : events.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Harakatlar tarixi hozircha mavjud emas.
              </p>
            ) : (
              <ol className="space-y-3">
                {events.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 text-xs">
                    <Clock className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {EVENT_LABELS[ev.action]}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {ev.actorName}
                      </div>
                      {ev.note && (
                        <p className="text-slate-700 dark:text-slate-300 mt-1">{ev.note}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
