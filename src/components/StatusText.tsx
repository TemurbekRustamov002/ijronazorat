import React from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  FileCheck2,
  Flag,
} from 'lucide-react';
import { TaskPriority, TaskStatus } from '../types';
import { PRIORITY_LABELS, STATUS_LABELS } from '../utils/taskHelpers';

export const StatusLabel: React.FC<{ status: TaskStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  switch (status) {
    case 'new':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Yangi' : STATUS_LABELS.new}</span>
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span>{STATUS_LABELS.in_progress}</span>
        </span>
      );
    case 'submitted':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
          <span>{STATUS_LABELS.submitted}</span>
        </span>
      );
    case 'revision_requested':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Kamchilik' : STATUS_LABELS.revision_requested}</span>
        </span>
      );
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Bajarildi' : STATUS_LABELS.approved}</span>
        </span>
      );
  }
};

export const PriorityLabel: React.FC<{
  priority: TaskPriority;
  blink?: boolean;
}> = ({ priority, blink = false }) => {
  const colorClass =
    priority === 'high'
      ? 'text-red-700 dark:text-red-400 font-semibold'
      : priority === 'medium'
      ? 'text-amber-700 dark:text-amber-400 font-medium'
      : 'text-slate-600 dark:text-slate-400 font-normal';

  const beaconClass =
    priority === 'high'
      ? 'bg-red-600'
      : priority === 'medium'
      ? 'bg-amber-500'
      : 'bg-blue-600';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${colorClass}`}>
      {blink ? (
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${beaconClass}`}
          />
          <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${beaconClass}`} />
        </span>
      ) : (
        <Flag className="w-3 h-3 shrink-0" />
      )}
      <span>{PRIORITY_LABELS[priority]}</span>
    </span>
  );
};
