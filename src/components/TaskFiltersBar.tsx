import React, { useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DeadlineFilter,
  Department,
  StaffMember,
  Task,
  TaskFilterState,
  TaskPriority,
  TaskStatus,
} from '../types';
import { exportTasksToPdf, exportTasksToXlsx } from '../utils/reportExport';

interface TaskFiltersBarProps {
  filters: TaskFilterState;
  onChange: (next: TaskFilterState) => void;
  onReset: () => void;
  filteredTasks: Task[];
  staffList: StaffMember[];
  departments: Department[];
  showAssigneeFilter: boolean;
  currentUserName: string;
}

const STATUS_TABS: { id: 'all' | TaskStatus; label: string }[] = [
  { id: 'all', label: 'Barchasi' },
  { id: 'new', label: 'Qabul qilinmagan' },
  { id: 'in_progress', label: 'Jarayonda' },
  { id: 'submitted', label: 'Tekshiruvda' },
  { id: 'revision_requested', label: 'Kamchilik' },
  { id: 'approved', label: 'Bajarildi' },
];

export const TaskFiltersBar: React.FC<TaskFiltersBarProps> = ({
  filters,
  onChange,
  onReset,
  filteredTasks,
  staffList,
  departments,
  showAssigneeFilter,
  currentUserName,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const hasActiveFilters =
    filters.search !== '' ||
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.deadline !== 'all' ||
    filters.assigneeId !== 'all' ||
    filters.departmentFilter !== 'all' ||
    filters.dateFrom !== '' ||
    filters.dateTo !== '';

  const handleXlsxExport = async () => {
    setExportingXlsx(true);
    try {
      await exportTasksToXlsx(filteredTasks, currentUserName);
    } finally {
      setExportingXlsx(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
      {/* Row 1: Search + Report Export (.xlsx & .pdf) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Topshiriq nomi, xodim yoki izoh bo'yicha qidirish..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              showAdvanced
                ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-600 dark:bg-blue-600'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Kengaytirilgan filtr</span>
          </button>

          <button
            type="button"
            disabled={filteredTasks.length === 0 || exportingXlsx}
            onClick={handleXlsxExport}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>{exportingXlsx ? 'Tayyorlanmoqda...' : 'Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            disabled={filteredTasks.length === 0}
            onClick={() => exportTasksToPdf(filteredTasks, currentUserName)}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
            <span>PDF hisobot (.pdf)</span>
          </button>
        </div>
      </div>

      {/* Row 2: Segmented Status Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl overflow-x-auto">
        {STATUS_TABS.map((tab) => {
          const active = filters.status === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange({ ...filters, status: tab.id })}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Row 3: Advanced Filters */}
      {showAdvanced && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {showAssigneeFilter && departments.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Bo'lim bo'yicha
              </label>
              <select
                value={filters.departmentFilter}
                onChange={(e) => onChange({ ...filters, departmentFilter: e.target.value })}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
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

          {showAssigneeFilter && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Xodim bo'yicha
              </label>
              <select
                value={filters.assigneeId}
                onChange={(e) => onChange({ ...filters, assigneeId: e.target.value })}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="all">Barcha xodimlar</option>
                {staffList.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Muddat holati
            </label>
            <select
              value={filters.deadline}
              onChange={(e) =>
                onChange({ ...filters, deadline: e.target.value as DeadlineFilter })
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="all">Barcha muddatlar</option>
              <option value="overdue">Muddati o'tgan</option>
              <option value="today">24 soat ichida</option>
              <option value="week">Shu hafta ichida</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Muhimlik darajasi
            </label>
            <select
              value={filters.priority}
              onChange={(e) =>
                onChange({ ...filters, priority: e.target.value as 'all' | TaskPriority })
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="all">Barchasi</option>
              <option value="high">Yuqori</option>
              <option value="medium">O'rta</option>
              <option value="low">Oddiy</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Muddatdan (dan)
            </label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Muddatgacha (gacha)
            </label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      )}

      {/* Result Count & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="inline-flex items-center gap-1.5 tabular-nums">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Ko'rsatilmoqda: {filteredTasks.length} ta topshiriq</span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium hover:underline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Filtrlarni tozalash</span>
          </button>
        )}
      </div>
    </div>
  );
};
