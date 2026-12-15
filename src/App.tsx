import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Building2,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Moon,
  Plus,
  Send,
  Sun,
  UserCircle2,
  Users,
} from 'lucide-react';
import {
  Department,
  StaffMember,
  Task,
  TaskFile,
  TaskFilterState,
} from './types';
import {
  clearAuthToken,
  setAuthToken,
  setUnauthorizedHandler,
} from './services/apiClient';
import {
  acknowledgeTask,
  approveTaskSubmission,
  assignStaffToDepartment,
  createDepartment,
  createStaffMemberByAdmin,
  createTask,
  deleteDepartment,
  deleteStaffMemberByAdmin,
  deleteTask,
  fetchCurrentUser,
  fetchDepartments,
  fetchStaff,
  fetchTasks,
  logoutSession,
  rejectTaskSubmission,
  submitTaskResult,
  updateDepartment,
  updateOwnProfile,
  updateStaffMemberByAdmin,
  updateTaskDetails,
} from './services/taskService';
import { uploadTaskFile } from './services/fileService';
import { filterTasks, getDeadlineMeta, ROLE_LABELS } from './utils/taskHelpers';
import { unlockAudioOnGesture } from './utils/soundAlert';
import { useTaskReminders } from './hooks/useTaskReminders';
import { useTheme } from './hooks/useTheme';
import { LoginScreen } from './components/LoginScreen';
import { NewTasksAlertBanner } from './components/NewTasksAlertBanner';
import { TaskFiltersBar } from './components/TaskFiltersBar';
import { TaskListSection } from './components/TaskListSection';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { FileViewerEditorModal } from './components/FileViewerEditorModal';
import { StaffManagementView } from './components/StaffManagementView';
import { DepartmentsView } from './components/DepartmentsView';
import { TelegramManagementView } from './components/TelegramManagementView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

type ActiveTab =
  | 'overview'
  | 'review'
  | 'my_tasks'
  | 'departments'
  | 'staff'
  | 'telegram'
  | 'profile';

const INITIAL_FILTERS: TaskFilterState = {
  search: '',
  status: 'all',
  priority: 'all',
  deadline: 'all',
  assigneeId: 'all',
  departmentFilter: 'all',
  dateFrom: '',
  dateTo: '',
};

function getDefaultTabForRole(role: StaffMember['role']): ActiveTab {
  if (role === 'admin') return 'departments';
  if (role === 'employee') return 'my_tasks';
  return 'overview';
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [sessionChecking, setSessionChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<StaffMember | null>(null);
  const [telegramConfigured, setTelegramConfigured] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [filters, setFilters] = useState<TaskFilterState>(INITIAL_FILTERS);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [filesRefreshTrigger, setFilesRefreshTrigger] = useState(0);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [activeFileModal, setActiveFileModal] = useState<{
    file: TaskFile;
    canEdit: boolean;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 5500);
  }, []);

  const handleSignOut = useCallback(() => {
    logoutSession().catch(() => {});
    clearAuthToken();
    setIsAuthenticated(false);
    setCurrentUser(null);
    setTasks([]);
    setStaffList([]);
    setDepartments([]);
    setSelectedTaskId(null);
    setActiveFileModal(null);
  }, []);

  // Automatically restore remembered session cookie on startup
  useEffect(() => {
    let mounted = true;
    fetchCurrentUser(true)
      .then((res) => {
        if (!mounted) return;
        setCurrentUser(res.user);
        setTelegramConfigured(Boolean(res.telegramConfigured));
        setIsAuthenticated(true);
        setActiveTab(getDefaultTabForRole(res.user.role));
      })
      .catch(() => {
        // No active session cookie — show LoginScreen
      })
      .finally(() => {
        if (mounted) setSessionChecking(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Register 401 handler so expired sessions cleanly return to login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuthToken();
      setIsAuthenticated(false);
      setCurrentUser(null);
      setTasks([]);
      setStaffList([]);
      setDepartments([]);
      setSelectedTaskId(null);
      setActiveFileModal(null);
      showToast('Sessiya muddati tugadi. Qaytadan kiring.');
    });
    return () => setUnauthorizedHandler(null);
  }, [showToast]);

  // Unlock Web Audio API on first user interaction
  useEffect(() => {
    const unlock = () => unlockAudioOnGesture();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const refreshAllData = useCallback(async (showSpinner = false) => {
    if (!isAuthenticated) return;
    if (showSpinner) setTasksLoading(true);
    try {
      const [meRes, deptRes, staffRes, taskRes] = await Promise.all([
        fetchCurrentUser(false),
        fetchDepartments(),
        fetchStaff(),
        fetchTasks(),
      ]);
      setCurrentUser(meRes.user);
      setTelegramConfigured(Boolean(meRes.telegramConfigured));
      setDepartments(Array.isArray(deptRes) ? deptRes : []);
      setStaffList(Array.isArray(staffRes) ? staffRes : []);
      setTasks(Array.isArray(taskRes) ? taskRes : []);
    } catch (err) {
      if (showSpinner) {
        showToast(err instanceof Error ? err.message : "Ma'lumotlarni yuklashda xatolik.");
      }
    } finally {
      setTasksLoading(false);
    }
  }, [isAuthenticated, showToast]);

  // Load workspace & keep live visibility-aware polling for reminders/updates
  useEffect(() => {
    if (!isAuthenticated) return;
    refreshAllData(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAllData(false);
      }
    }, 8000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshAllData(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, refreshAllData]);

  const uid = currentUser?.uid ?? null;
  const safeTasks = useMemo(() => (Array.isArray(tasks) ? tasks : []), [tasks]);

  // Real-time Audio Sound Notification + 30-min Signal + In-Progress Submission Reminder
  const myTasks = useMemo(
    () => (uid ? safeTasks.filter((t) => t.assigneeId === uid) : []),
    [safeTasks, uid]
  );
  const myNewTasks = useMemo(
    () => myTasks.filter((t) => t.status === 'new'),
    [myTasks]
  );
  const myRevisionTasks = useMemo(
    () => myTasks.filter((t) => t.status === 'revision_requested'),
    [myTasks]
  );
  const myInProgressTasks = useMemo(
    () => myTasks.filter((t) => t.status === 'in_progress'),
    [myTasks]
  );

  const {
    nextUnacceptedInMin,
    nextInProgressInMin,
    testUnacceptedSignal,
    testInProgressSignal,
  } = useTaskReminders({
    uid,
    tasksLoading,
    newTasks: myNewTasks,
    revisionTasks: myRevisionTasks,
    inProgressTasks: myInProgressTasks,
    onToast: showToast,
  });

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isDirector = currentUser?.role === 'director' || isSuperAdmin;
  const isStaffAdmin = currentUser?.role === 'admin' || isDirector;
  const isAdminOnly = currentUser?.role === 'admin';
  const isSupervisor = isDirector || currentUser?.role === 'manager';

  const submittedForReviewTasks = useMemo(() => {
    if (!currentUser || !isSupervisor) return [];
    return safeTasks.filter(
      (t) => t.status === 'submitted' && (isDirector || t.assignerId === currentUser.uid)
    );
  }, [safeTasks, currentUser, isSupervisor, isDirector]);

  const baseTasksForTab = useMemo(() => {
    if (activeTab === 'review') return submittedForReviewTasks;
    if (activeTab === 'my_tasks') return myTasks;
    return safeTasks;
  }, [activeTab, safeTasks, submittedForReviewTasks, myTasks]);

  const filteredTasks = useMemo(
    () => filterTasks(baseTasksForTab, filters),
    [baseTasksForTab, filters]
  );

  const selectedTask = useMemo(
    () => safeTasks.find((t) => t.id === selectedTaskId) ?? null,
    [safeTasks, selectedTaskId]
  );

  const kpis = useMemo(() => {
    const scope = activeTab === 'my_tasks' ? myTasks : safeTasks;
    const total = scope.length;
    const unaccepted = scope.filter((t) => t.status === 'new').length;
    const inReview = scope.filter((t) => t.status === 'submitted').length;
    const overdue = scope.filter((t) => getDeadlineMeta(t).state === 'overdue').length;
    return { total, unaccepted, inReview, overdue };
  }, [safeTasks, myTasks, activeTab]);

  if (sessionChecking) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center animate-pulse">
          <CheckSquare className="w-5 h-5 text-blue-400" />
        </div>
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Sessiya tekshirilmoqda...
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return (
      <>
        <LoginScreen
          theme={theme}
          onToggleTheme={toggleTheme}
          onAuthenticated={(token, user, tgConfigured) => {
            setAuthToken(token);
            setIsAuthenticated(true);
            setCurrentUser(user);
            setTelegramConfigured(tgConfigured);
            setActiveTab(getDefaultTabForRole(user.role));
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!currentUser.active) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Hisobingiz vaqtincha faol emas
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tashkilot rahbari yoki admin sizning hisobingizni faolsizlantirgan. Qayta
            faollashtirish uchun mas'ulga murojaat qiling.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium"
          >
            Chiqish
          </button>
        </div>
      </div>
    );
  }

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = isSupervisor
    ? [
        { id: 'overview', label: 'Boshqaruv', icon: ClipboardList },
        {
          id: 'review',
          label: 'Tekshiruvda',
          icon: ClipboardCheck,
          badge: submittedForReviewTasks.length,
        },
        {
          id: 'my_tasks',
          label: 'Mening ishim',
          icon: BellRing,
          badge: myNewTasks.length + myRevisionTasks.length,
        },
        { id: 'departments', label: "Bo'limlar", icon: Building2 },
        { id: 'staff', label: 'Xodimlar', icon: Users },
        ...(isSuperAdmin
          ? [{ id: 'telegram' as const, label: 'Telegram Bot', icon: Send }]
          : []),
        { id: 'profile', label: 'Kabinet', icon: UserCircle2 },
      ]
    : isAdminOnly
    ? [
        { id: 'departments', label: "Bo'limlar", icon: Building2 },
        { id: 'staff', label: 'Xodimlar', icon: Users },
        {
          id: 'my_tasks',
          label: 'Mening ishim',
          icon: BellRing,
          badge: myNewTasks.length + myRevisionTasks.length,
        },
        { id: 'profile', label: 'Kabinet', icon: UserCircle2 },
      ]
    : [
        {
          id: 'my_tasks',
          label: 'Topshiriqlar',
          icon: ClipboardList,
          badge: myNewTasks.length + myRevisionTasks.length,
        },
        { id: 'profile', label: 'Kabinet', icon: UserCircle2 },
      ];

  const mobileNavItems = isSupervisor
    ? [
        navItems[0], // Boshqaruv
        navItems[1], // Tekshiruvda
        navItems[3], // Bo'limlar
        navItems[4], // Xodimlar
        navItems[navItems.length - 1], // Kabinet
      ]
    : navItems;

  const pageTitleMap: Record<ActiveTab, string> = {
    overview: 'Tashkilot topshiriqlari nazorati',
    review: 'Tekshiruv kutilayotgan natijalar',
    my_tasks: 'Mening shaxsiy topshiriqlarim',
    departments: "Bo'limlar va tashkiliy tuzilma",
    staff: 'Xodimlar, loginlar va rollar',
    telegram: 'Telegram bot va kanal boshqaruvi',
    profile: 'Shaxsiy kabinet',
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4 text-blue-400" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              IjroNazorat
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={theme === 'dark' ? 'Kun rejimi' : 'Tun rejimi'}
            title={theme === 'dark' ? 'Kun rejimiga o‘tish' : 'Tun rejimiga o‘tish'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setFilters(INITIAL_FILTERS);
                }}
                className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-bold px-2 py-0.5 rounded-md ${
                      active
                        ? 'bg-blue-600 dark:bg-slate-900 text-white'
                        : 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <PWAInstallButton />
          <div className="text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {currentUser.displayName}
            </div>
            <div className="text-slate-500 dark:text-slate-400 truncate">
              @{currentUser.username} · {ROLE_LABELS[currentUser.role]}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 md:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4 text-blue-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {pageTitleMap[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('telegram');
                  setFilters(INITIAL_FILTERS);
                }}
                className={`md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border ${
                  activeTab === 'telegram'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
                aria-label="Telegram bot boshqaruvi"
                title="Telegram bot va kanal boshqaruvi"
              >
                <Send className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label={theme === 'dark' ? 'Kun rejimi' : 'Tun rejimi'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {isSupervisor && (
              <button
                type="button"
                onClick={() => {
                  setEditingTask(null);
                  setShowTaskModal(true);
                }}
                className="min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Topshiriq biriktirish</span>
                <span className="sm:hidden">Biriktirish</span>
              </button>
            )}
          </div>
        </header>

        {/* Live Toast Alert */}
        {toastMessage && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-lg">
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-300 dark:text-blue-100 hover:text-white text-xs font-semibold"
            >
              Yopish
            </button>
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 md:pb-10 space-y-5">
          {(activeTab === 'my_tasks' || activeTab === 'overview') && (
            <NewTasksAlertBanner
              newTasks={myNewTasks}
              revisionTasks={myRevisionTasks}
              inProgressTasks={myInProgressTasks}
              nextUnacceptedInMin={nextUnacceptedInMin}
              nextInProgressInMin={nextInProgressInMin}
              onTestUnacceptedSignal={testUnacceptedSignal}
              onTestInProgressSignal={testInProgressSignal}
              onAcknowledge={async (t) => {
                await acknowledgeTask(t);
                await refreshAllData(false);
                showToast(`"${t.title}" ishga qabul qilindi`);
              }}
              onOpenTask={(t) => setSelectedTaskId(t.id)}
            />
          )}

          {(activeTab === 'overview' ||
            activeTab === 'review' ||
            activeTab === 'my_tasks') && (
            <>
              <section
                aria-label="Asosiy ko'rsatkichlar"
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
              >
                <button
                  type="button"
                  onClick={() => setFilters({ ...INITIAL_FILTERS })}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Jami topshiriqlar
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                    {kpis.total}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...INITIAL_FILTERS, status: 'new' })}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Qabul qilinmagan
                  </div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      kpis.unaccepted > 0
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {kpis.unaccepted}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...INITIAL_FILTERS, status: 'submitted' })}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:border-amber-300 dark:hover:border-amber-700 transition-colors"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">Tekshiruvda</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      kpis.inReview > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {kpis.inReview}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...INITIAL_FILTERS, deadline: 'overdue' })}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 hover:border-red-300 dark:hover:border-red-700 transition-colors"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Muddati o'tgan
                  </div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      kpis.overdue > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {kpis.overdue}
                  </div>
                </button>
              </section>

              <TaskFiltersBar
                filters={filters}
                onChange={setFilters}
                onReset={() => setFilters(INITIAL_FILTERS)}
                filteredTasks={filteredTasks}
                staffList={staffList}
                departments={departments}
                showAssigneeFilter={isSupervisor && activeTab !== 'my_tasks'}
                currentUserName={currentUser.displayName}
              />

              <TaskListSection
                tasks={filteredTasks}
                loading={tasksLoading}
                currentUser={currentUser}
                showAssigneeColumn={isSupervisor && activeTab !== 'my_tasks'}
                onSelectTask={(t) => setSelectedTaskId(t.id)}
                onAcknowledgeTask={async (t) => {
                  await acknowledgeTask(t);
                  await refreshAllData(false);
                  showToast(`"${t.title}" ishga qabul qilindi`);
                }}
                onCreateClick={
                  isSupervisor
                    ? () => {
                        setEditingTask(null);
                        setShowTaskModal(true);
                      }
                    : undefined
                }
              />
            </>
          )}

          {activeTab === 'departments' && (isSupervisor || isStaffAdmin) && (
            <DepartmentsView
              currentUser={currentUser}
              departments={departments}
              staffList={staffList}
              tasks={tasks}
              onCreateDepartment={async (input) => {
                await createDepartment(input);
                await refreshAllData(false);
                showToast(`"${input.name}" bo'limi yaratildi`);
              }}
              onUpdateDepartment={async (dept, input) => {
                await updateDepartment(dept, input);
                await refreshAllData(false);
                showToast(`"${input.name}" bo'limi yangilandi`);
              }}
              onDeleteDepartment={async (deptId) => {
                await deleteDepartment(deptId);
                await refreshAllData(false);
                showToast("Bo'lim o'chirildi");
              }}
              onAssignStaff={async (member, dept) => {
                await assignStaffToDepartment(member, dept);
                await refreshAllData(false);
                showToast(
                  dept
                    ? `${member.displayName} "${dept.name}" bo'limiga biriktirildi`
                    : `${member.displayName} bo'limdan chiqarildi`
                );
              }}
            />
          )}

          {activeTab === 'staff' && (isSupervisor || isStaffAdmin) && (
            <StaffManagementView
              currentUser={currentUser}
              staffList={staffList}
              departments={departments}
              tasks={tasks}
              onCreateStaff={async (input) => {
                await createStaffMemberByAdmin(input);
                await refreshAllData(false);
                showToast(`${input.displayName} (@${input.username}) yaratildi`);
              }}
              onUpdateStaff={async (targetUid, updates) => {
                await updateStaffMemberByAdmin(targetUid, updates);
                await refreshAllData(false);
                showToast("Xodim ma'lumotlari va kirish sozlamalari yangilandi");
              }}
              onDeleteStaff={async (member) => {
                await deleteStaffMemberByAdmin(member);
                await refreshAllData(false);
                showToast(`${member.displayName} ro'yxatdan o'chirildi`);
              }}
            />
          )}

          {activeTab === 'telegram' && isSuperAdmin && (
            <TelegramManagementView
              onTelegramConfigChanged={() => {
                refreshAllData(false);
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileSettingsView
              currentUser={currentUser}
              theme={theme}
              onToggleTheme={toggleTheme}
              onSaveProfile={async (updates) => {
                await updateOwnProfile(currentUser.uid, updates);
                await refreshAllData(false);
                showToast('Profilingiz saqlandi');
              }}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobil navigatsiya"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid ${
          mobileNavItems.length === 5
            ? 'grid-cols-5'
            : mobileNavItems.length === 4
            ? 'grid-cols-4'
            : 'grid-cols-2'
        } items-center`}
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setFilters(INITIAL_FILTERS);
              }}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium tracking-tight truncate max-w-[80px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <TaskFormModal
        open={showTaskModal}
        onClose={() => {
          setShowTaskModal(false);
          setEditingTask(null);
        }}
        currentUser={currentUser}
        staffList={staffList}
        departments={departments}
        editingTask={editingTask}
        onCreateTask={async ({
          title,
          description,
          priority,
          dueDate,
          assignee,
          attachments,
        }) => {
          const newTask = await createTask({
            title,
            description,
            priority,
            dueDate,
            assignee,
          });
          if (attachments && attachments.length > 0) {
            for (const file of attachments) {
              await uploadTaskFile(newTask.id, 'attachment', file);
            }
          }
          await refreshAllData(false);
          showToast(`Topshiriq ${assignee.displayName}ga biriktirildi`);
        }}
        onUpdateTask={async (task, updates) => {
          await updateTaskDetails(task, updates);
          await refreshAllData(false);
          showToast('Topshiriq yangilandi');
        }}
      />

      <TaskDetailDrawer
        task={selectedTask}
        currentUser={currentUser}
        filesRefreshTrigger={filesRefreshTrigger}
        telegramConfigured={telegramConfigured}
        onClose={() => setSelectedTaskId(null)}
        onAcknowledge={async (t) => {
          await acknowledgeTask(t);
          await refreshAllData(false);
          showToast('Topshiriq qabul qilindi');
        }}
        onSubmitResult={async (t, note, link) => {
          await submitTaskResult(t, note, link);
          await refreshAllData(false);
          showToast('Natija rahbar tekshiruviga yuborildi');
        }}
        onApprove={async (t, note) => {
          await approveTaskSubmission(t, note);
          await refreshAllData(false);
          showToast('Topshiriq qabul qilindi va yakunlandi');
        }}
        onReject={async (t, reason) => {
          await rejectTaskSubmission(t, reason);
          await refreshAllData(false);
          showToast('Topshiriq kamchilik sababi bilan qaytarildi');
        }}
        onEdit={(t) => {
          setEditingTask(t);
          setShowTaskModal(true);
        }}
        onDelete={async (id) => {
          await deleteTask(id);
          await refreshAllData(false);
          showToast("Topshiriq o'chirildi");
        }}
        onOpenFile={(file, canEdit) => setActiveFileModal({ file, canEdit })}
        onNotify={showToast}
      />

      <FileViewerEditorModal
        file={activeFileModal?.file ?? null}
        canEdit={activeFileModal?.canEdit ?? false}
        currentUser={currentUser}
        onClose={() => setActiveFileModal(null)}
        onSaved={(msg) => {
          setFilesRefreshTrigger((n) => n + 1);
          showToast(msg);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
