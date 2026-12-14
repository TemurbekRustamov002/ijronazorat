import React, { useState } from 'react';
import { Check, ChevronRight, Inbox, Plus } from 'lucide-react';
import { StaffMember, Task } from '../types';
import { formatShortDate, getDeadlineMeta } from '../utils/taskHelpers';
import { PriorityLabel, StatusLabel } from './StatusText';

interface TaskListSectionProps {
  tasks: Task[];
  loading: boolean;
  currentUser: StaffMember;
  showAssigneeColumn: boolean;
  onSelectTask: (task: Task) => void;
  onAcknowledgeTask: (task: Task) => Promise<void>;
  onCreateClick?: () => void;
}

export const TaskListSection: React.FC<TaskListSectionProps> = ({
  tasks,
  loading,
  currentUser,
  showAssigneeColumn,
  onSelectTask,
  onAcknowledgeTask,
  onCreateClick,
}) => {
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
              <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-1/3" />
            </div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
          </div>
        ))}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
          <Inbox className="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
          Topshiriqlar topilmadi
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-5">
          Tanlangan filtrlar bo'yicha topshiriq mavjud emas yoki hali topshiriq biriktirilmagan.
        </p>
        {onCreateClick && (
          <button
            type="button"
            onClick={onCreateClick}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            <span>Birinchi topshiriqni biriktirish</span>
          </button>
        )}
      </div>
    );
  }

  const handleQuickAccept = async (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    setAckBusyId(task.id);
    try {
      await onAcknowledgeTask(task);
    } finally {
      setAckBusyId(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      {/* Desktop Table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4">Topshiriq</th>
              {showAssigneeColumn && <th className="py-3 px-4">Mas'ul xodim</th>}
              <th className="py-3 px-4">Muhimlik</th>
              <th className="py-3 px-4">Holat</th>
              <th className="py-3 px-4">Muddat (Deadline)</th>
              <th className="py-3 px-4">Qabul qilinishi</th>
              <th className="py-3 px-4 text-right">Amal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {tasks.map((task) => {
              const dm = getDeadlineMeta(task);
              const isMineToAccept =
                task.assigneeId === currentUser.uid && task.status === 'new';
              const shouldBlink =
                task.status === 'new' || task.status === 'revision_requested';
              const rowHighlight =
                shouldBlink && task.priority === 'high'
                  ? 'bg-red-50/40 dark:bg-red-950/20'
                  : shouldBlink && task.priority === 'medium'
                  ? 'bg-amber-50/35 dark:bg-amber-950/15'
                  : '';

              return (
                <tr
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${rowHighlight}`}
                >
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      Beruvchi: {task.assignerName}
                      {task.revisionCount > 0 ? ` · ${task.revisionCount}x qaytarilgan` : ''}
                    </div>
                  </td>
                  {showAssigneeColumn && (
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {task.assigneeName}
                      </div>
                      {task.assigneeDepartment && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {task.assigneeDepartment}
                        </div>
                      )}
                    </td>
                  )}
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <PriorityLabel priority={task.priority} blink={shouldBlink} />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusLabel status={task.status} />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-mono tabular-nums text-xs text-slate-800 dark:text-slate-200">
                      {formatShortDate(task.dueAt)}
                    </div>
                    <div className={`text-[11px] ${dm.toneClass}`}>{dm.label}</div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                    {task.acknowledgedAt ? (
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatShortDate(task.acknowledgedAt)}
                      </span>
                    ) : (
                      <span className="text-blue-700 dark:text-blue-400 font-semibold">
                        Qabul qilinmagan
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {isMineToAccept ? (
                      <button
                        type="button"
                        disabled={ackBusyId === task.id}
                        onClick={(e) => handleQuickAccept(e, task)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Qabul qildim</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                        <span>Ochish</span>
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile & Tablet Touch List */}
      <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
        {tasks.map((task) => {
          const dm = getDeadlineMeta(task);
          const isMineToAccept =
            task.assigneeId === currentUser.uid && task.status === 'new';
          const shouldBlink =
            task.status === 'new' || task.status === 'revision_requested';

          return (
            <div
              key={task.id}
              onClick={() => onSelectTask(task)}
              className={`p-4 space-y-2.5 active:bg-slate-50 dark:active:bg-slate-800/70 cursor-pointer ${
                shouldBlink && task.priority === 'high'
                  ? 'bg-red-50/40 dark:bg-red-950/20'
                  : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusLabel status={task.status} compact />
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <PriorityLabel priority={task.priority} blink={shouldBlink} />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {task.title}
                  </h3>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {showAssigneeColumn ? (
                  <span>Xodim: {task.assigneeName}</span>
                ) : (
                  <span>Beruvchi: {task.assignerName}</span>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatShortDate(task.dueAt)}
                </span>
                <span aria-hidden="true">·</span>
                <span className={dm.toneClass}>{dm.label}</span>
              </div>

              {task.status === 'revision_requested' && task.rejectionReason && (
                <p className="text-xs text-red-700 dark:text-red-400 line-clamp-2">
                  Kamchilik: {task.rejectionReason}
                </p>
              )}

              {isMineToAccept && (
                <button
                  type="button"
                  disabled={ackBusyId === task.id}
                  onClick={(e) => handleQuickAccept(e, task)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  <Check className="w-4 h-4" />
                  <span>{ackBusyId === task.id ? 'Saqlanmoqda...' : 'Qabul qildim'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
