import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Check,
  Clock,
  Send,
  Volume2,
} from 'lucide-react';
import { Task, TaskPriority } from '../types';
import { formatShortDate, getDeadlineMeta, PRIORITY_LABELS } from '../utils/taskHelpers';
import { playInProgressReminderSound, playTaskNotificationSound } from '../utils/soundAlert';
import { PriorityLabel } from './StatusText';

interface NewTasksAlertBannerProps {
  newTasks: Task[];
  revisionTasks: Task[];
  inProgressTasks: Task[];
  nextUnacceptedInMin?: number;
  nextInProgressInMin?: number;
  onTestUnacceptedSignal?: () => void;
  onTestInProgressSignal?: () => void;
  onAcknowledge: (task: Task) => Promise<void>;
  onOpenTask: (task: Task) => void;
}

function getBlinkBoxClass(priority: TaskPriority): string {
  if (priority === 'high') {
    return 'border-2 border-red-600 dark:border-red-500 bg-red-50/75 dark:bg-red-950/35 animate-priority-high';
  }
  if (priority === 'medium') {
    return 'border-2 border-amber-500 dark:border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 animate-priority-medium';
  }
  return 'border-2 border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 animate-priority-low';
}

export const NewTasksAlertBanner: React.FC<NewTasksAlertBannerProps> = ({
  newTasks,
  revisionTasks,
  inProgressTasks,
  nextUnacceptedInMin = 30,
  nextInProgressInMin = 30,
  onTestUnacceptedSignal,
  onTestInProgressSignal,
  onAcknowledge,
  onOpenTask,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (
    newTasks.length === 0 &&
    revisionTasks.length === 0 &&
    inProgressTasks.length === 0
  ) {
    return null;
  }

  // Highest priority among unaccepted tasks drives container blink intensity
  const topPriority: TaskPriority = newTasks.some((t) => t.priority === 'high')
    ? 'high'
    : newTasks.some((t) => t.priority === 'medium')
    ? 'medium'
    : 'low';

  const hasUrgentInProgress = inProgressTasks.some((t) => {
    const st = getDeadlineMeta(t).state;
    return st === 'overdue' || st === 'today';
  });

  const handleAccept = async (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    setBusyId(task.id);
    try {
      await onAcknowledge(task);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Muhim topshiriqlar va eslatmalar" className="space-y-4">
      {newTasks.length > 0 && (
        <div className={`rounded-2xl p-4 sm:p-5 transition-colors ${getBlinkBoxClass(topPriority)}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                  topPriority === 'high'
                    ? 'bg-red-600'
                    : topPriority === 'medium'
                    ? 'bg-amber-600'
                    : 'bg-blue-600'
                }`}
              >
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Sizga {newTasks.length} ta yangi topshiriq keldi — qabul qilishingiz shart
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Muhimlik darajasi: <strong>{PRIORITY_LABELS[topPriority]}</strong>. Har 30
                  daqiqada takroriy signal beriladi (keyingi signal: ~{nextUnacceptedInMin} daq).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onTestUnacceptedSignal
                  ? onTestUnacceptedSignal()
                  : playTaskNotificationSound(topPriority, true)
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              title="Ovozli bildirishnomani eshitish"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Signal</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            {newTasks.map((task) => {
              const dm = getDeadlineMeta(task);
              const isBusy = busyId === task.id;
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task)}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors first:rounded-t-xl last:rounded-b-xl"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityLabel priority={task.priority} blink />
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span>Beruvchi: {task.assignerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Muddat: {formatShortDate(task.dueAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={dm.toneClass}>{dm.label}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleAccept(e, task)}
                      disabled={isBusy}
                      className={`flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-60 ${
                        task.priority === 'high'
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{isBusy ? 'Saqlanmoqda...' : 'Qabul qildim'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTask(task);
                      }}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      aria-label="Batafsil ko'rish"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {revisionTasks.length > 0 && (
        <div className="rounded-2xl border-2 border-red-500 dark:border-red-600 bg-red-50/75 dark:bg-red-950/35 p-4 sm:p-5 animate-priority-high">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {revisionTasks.length} ta topshiriq kamchilik sababi bilan qaytarildi
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Rahbar izohini o'qing, kamchilikni bartaraf etib qayta topshiring.
              </p>
            </div>
          </div>

          <div className="divide-y divide-red-200 dark:divide-red-900/60 bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900">
            {revisionTasks.map((task) => (
              <div
                key={task.id}
                onClick={() => onOpenTask(task)}
                className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors first:rounded-t-xl last:rounded-b-xl"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {task.title}
                  </div>
                  <p className="text-xs text-red-700 dark:text-red-400 line-clamp-2">
                    Kamchilik sababi: {task.rejectionReason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTask(task);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  Tuzatib topshirish
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {inProgressTasks.length > 0 && (
        <div
          className={`rounded-2xl p-4 sm:p-5 transition-colors ${
            hasUrgentInProgress
              ? 'border-2 border-amber-500 dark:border-amber-600 bg-amber-50/75 dark:bg-amber-950/30'
              : 'border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Jarayonda {inProgressTasks.length} ta topshiriq bor — natijani topshiring
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Muddatidan kechikmaslik uchun bajarilgan ish hisoboti va fayllarni «Natijani
                  topshiring» orqali yuboring (eslatma har 30 daqiqada: ~{nextInProgressInMin} daq).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onTestInProgressSignal
                  ? onTestInProgressSignal()
                  : playInProgressReminderSound(hasUrgentInProgress, true)
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-white/90 dark:bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              title="Topshirish eslatma signalini eshitish"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Eslatma</span>
            </button>
          </div>

          <div className="divide-y divide-amber-200/80 dark:divide-amber-900/50 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900">
            {inProgressTasks.map((task) => {
              const dm = getDeadlineMeta(task);
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task)}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors first:rounded-t-xl last:rounded-b-xl"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityLabel priority={task.priority} />
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Muddat: {formatShortDate(task.dueAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={dm.toneClass}>{dm.label}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTask(task);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-semibold hover:bg-amber-700 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Natijani topshirish</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
