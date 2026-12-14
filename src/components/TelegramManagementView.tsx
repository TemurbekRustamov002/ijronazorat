import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  FileUp,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  TelegramLogEntry,
  TelegramProfileStatus,
  TelegramProfileSummary,
  TelegramSettings,
  TelegramStatusResponse,
} from '../types';
import {
  activateTelegramProfile,
  checkTelegramProfile,
  clearTelegramLogs,
  createTelegramProfile,
  deleteTelegramProfile,
  fetchTelegramStatus,
  sendTelegramTestMessage,
  syncPendingTelegramFiles,
  updateTelegramProfile,
  updateTelegramSettings,
} from '../services/telegramService';
import { formatDateTime } from '../utils/taskHelpers';

interface TelegramManagementViewProps {
  onTelegramConfigChanged?: () => void;
  onNotify?: (message: string) => void;
}

type LogFilter = 'all' | 'file' | 'health' | 'error';

const STATUS_BADGE: Record<
  TelegramProfileStatus,
  { label: string; cls: string }
> = {
  connected: {
    label: 'Ulangan (Faol)',
    cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  warning: {
    label: 'Admin huquqi yetishmaydi',
    cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  error: {
    label: 'Ulanish xatosi',
    cls: 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  },
  unchecked: {
    label: 'Tekshirilmagan',
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

const LOG_KIND_LABEL: Record<TelegramLogEntry['kind'], string> = {
  file: 'Fayl arxivi',
  task_event: 'Topshiriq xabari',
  test: 'Test xabari',
  health_check: 'Holat tekshiruvi',
};

export const TelegramManagementView: React.FC<TelegramManagementViewProps> = ({
  onTelegramConfigChanged,
  onNotify,
}) => {
  const [data, setData] = useState<TelegramStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState<TelegramProfileSummary | null>(null);
  const [label, setLabel] = useState('');
  const [botToken, setBotToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [channelId, setChannelId] = useState('');
  const [activateOnSave, setActivateOnSave] = useState(true);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  const loadStatus = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const resp = await fetchTelegramStatus();
      setData(resp);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Telegram holatini yuklashda xatolik yuz berdi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus(true);
  }, [loadStatus]);

  const openCreateForm = () => {
    setEditingProfile(null);
    setLabel('');
    setBotToken('');
    setChannelId('');
    setShowToken(false);
    setActivateOnSave(true);
    setShowForm(true);
    setError(null);
  };

  const openEditForm = (p: TelegramProfileSummary) => {
    setEditingProfile(p);
    setLabel(p.label);
    setBotToken('');
    setChannelId(p.channelId);
    setShowToken(false);
    setActivateOnSave(p.isActive);
    setShowForm(true);
    setError(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!editingProfile && !botToken.trim()) {
      setError('Bot API tokenini kiriting.');
      return;
    }
    if (!channelId.trim()) {
      setError("Kanal ID yoki @username kiriting.");
      return;
    }

    setBusyAction('save_profile');
    try {
      if (editingProfile) {
        const res = await updateTelegramProfile(editingProfile.id, {
          label: label.trim() || editingProfile.label,
          botToken: botToken.trim() || undefined,
          channelId: channelId.trim(),
          activate: activateOnSave,
        });
        setData(res.status);
        onNotify?.(
          res.profile.lastStatus === 'connected'
            ? `"${res.profile.label}" yangilandi va kanalga ulandi`
            : `"${res.profile.label}" saqlandi (${res.profile.lastError || 'tekshiring'})`
        );
      } else {
        const res = await createTelegramProfile({
          label: label.trim() || 'Asosiy Telegram kanal',
          botToken: botToken.trim(),
          channelId: channelId.trim(),
          activate: activateOnSave,
        });
        setData(res.status);
        onNotify?.(
          res.profile.lastStatus === 'connected'
            ? `"${res.profile.label}" muvaffaqiyatli biriktirildi`
            : `"${res.profile.label}" qo'shildi, lekin kanal holatini tekshiring`
        );
      }
      setShowForm(false);
      setEditingProfile(null);
      setBotToken('');
      onTelegramConfigChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Profilni saqlashda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSetting = async (key: keyof TelegramSettings) => {
    if (!data) return;
    setError(null);
    setBusyAction(`setting_${key}`);
    try {
      const next = await updateTelegramSettings({
        [key]: !data.settings[key],
      });
      setData(next);
      onTelegramConfigChanged?.();
      onNotify?.('Telegram avtomatik yuborish sozlamasi yangilandi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sozlamani saqlashda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleActivate = async (profileId: string) => {
    setError(null);
    setBusyAction(`activate_${profileId}`);
    try {
      const next = await activateTelegramProfile(profileId);
      setData(next);
      onTelegramConfigChanged?.();
      onNotify?.('Faol Telegram bot va kanal almashtirildi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faollashtirishda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckProfile = async (profileId: string) => {
    setError(null);
    setBusyAction(`check_${profileId}`);
    try {
      const res = await checkTelegramProfile(profileId);
      setData(res.status);
      onNotify?.('Bot va kanal holati qayta tekshirildi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Holatni tekshirishda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestMessage = async (profileId?: string) => {
    setError(null);
    setBusyAction(`test_${profileId || 'active'}`);
    try {
      const res = await sendTelegramTestMessage(profileId);
      setData(res.status);
      onNotify?.('Test xabari Telegram kanalga muvaffaqiyatli yuborildi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test xabarini yuborishda xatolik.');
      await loadStatus(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncPending = async () => {
    setError(null);
    setBusyAction('sync_pending');
    try {
      const res = await syncPendingTelegramFiles();
      setData(res.status);
      onNotify?.(
        res.attempted === 0
          ? 'Yuborilmay qolgan faol fayllar mavjud emas'
          : `${res.synced} ta fayl Telegram kanalga yuborildi${
              res.failed > 0 ? `, ${res.failed} tasi xatolik bilan qoldi` : ''
            }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fayllarni sinxronlashda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    setError(null);
    setBusyAction(`delete_${profileId}`);
    try {
      const next = await deleteTelegramProfile(profileId);
      setData(next);
      setConfirmDeleteId(null);
      onTelegramConfigChanged?.();
      onNotify?.("Telegram profili o'chirildi");
    } catch (err) {
      setError(err instanceof Error ? err.message : "O'chirishda xatolik.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearLogs = async () => {
    setError(null);
    setBusyAction('clear_logs');
    try {
      const next = await clearTelegramLogs();
      setData(next);
      onNotify?.('Telegram yuborish jurnali tozalandi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jurnalni tozalashda xatolik.');
    } finally {
      setBusyAction(null);
    }
  };

  const filteredLogs = useMemo(() => {
    const logs = Array.isArray(data?.logs) ? data.logs : [];
    if (logFilter === 'all') return logs;
    if (logFilter === 'error') return logs.filter((l) => l.status === 'error');
    if (logFilter === 'health') {
      return logs.filter((l) => l.kind === 'health_check' || l.kind === 'test');
    }
    return logs.filter((l) => l.kind === logFilter);
  }, [data?.logs, logFilter]);

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Telegram bot va kanal ma'lumotlari yuklanmoqda...
      </div>
    );
  }

  const profiles = Array.isArray(data?.profiles) ? data.profiles : [];
  const stats = data?.stats;
  const settings = data?.settings;

  return (
    <div className="space-y-5">
      {/* Header & Main Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Telegram Bot va Kanal Boshqaruvi
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Yangi bot va kanal biriktirish, avtomatik yuborishni sozlash va holatni real vaqtda kuzatish
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => loadStatus(false)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Yangilash</span>
          </button>

          {data?.configured && (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleTestMessage()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {busyAction === 'test_active' ? 'Yuborilmoqda...' : 'Test xabari'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleSyncPending}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-60"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'sync_pending'
                    ? 'Sinxronlanmoqda...'
                    : `Yuborilmagan fayllar (${stats?.pendingFiles ?? 0})`}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Yangi bot va kanal biriktirish</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Monitoring KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Faol ulanish holati</div>
          <div className="mt-1.5 flex items-center gap-2">
            {data?.configured ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {data?.configured
                ? data.activeLabel || 'Ulangan'
                : settings && !settings.enabled
                ? "Vaqtincha o'chirilgan"
                : 'Biriktirilmagan'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate font-mono">
            {data?.activeChannelId
              ? `${data.activeBotUsername ? `@${data.activeBotUsername} · ` : ''}${data.activeChannelId}`
              : 'Kanal tanlanmagan'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Arxivlangan faol fayllar
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {stats?.archivedFiles ?? 0}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500">
              {' '}
              / {stats?.totalActiveFiles ?? 0}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Serverdan 5 kundan keyin o'chsa ham kanalda saqlanadi
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Yuborilmay qolgan fayllar
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              (stats?.pendingFiles ?? 0) > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {stats?.pendingFiles ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Xatolik bilan qolgan: {stats?.failedFiles ?? 0} ta
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Avtomatik yuborishlar tarixi
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {stats?.sentMessagesCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Xatoliklar soni: {stats?.errorCount ?? 0} ta
          </div>
        </div>
      </div>

      {/* Add / Edit Bot & Channel Form */}
      {showForm && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingProfile
                ? `"${editingProfile.label}" profilini tahrirlash`
                : 'Yangi Telegram Bot va Kanal biriktirish'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingProfile(null);
              }}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Yopish
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-1 leading-relaxed">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Bot va kanalni ulash tartibi:
            </div>
            <p>
              1) Telegramda <span className="font-mono">@BotFather</span> orqali bot yarating va API tokenini oling.
            </p>
            <p>
              2) Botni Telegram kanalingizga <strong>Administrator</strong> qilib qo'shing va <strong>Xabar yuborish (Post messages)</strong> ruxsatini yoqing.
            </p>
            <p>
              3) Ochiq kanal uchun <span className="font-mono">@kanal_nomi</span>, yopiq kanal uchun esa <span className="font-mono">-100...</span> ko'rinishidagi kanal ID sini kiriting.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Profil nomi
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Masalan: Asosiy ijro kanali"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Telegram Bot API Token
              </label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder={
                    editingProfile
                      ? `O'zgartirish uchun kiriting (${editingProfile.tokenPreview})`
                      : '1234567890:AAH...'
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-10 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Tokenni ko'rsatish"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Kanal ID yoki @username
              </label>
              <input
                type="text"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="-1001234567890 yoki @ijro_arxiv"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={activateOnSave}
                onChange={(e) => setActivateOnSave(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Saqlangandan so'ng darhol faol kanal sifatida ishlatish</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingProfile(null);
                }}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={busyAction === 'save_profile'}
                className="min-h-[40px] px-5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
              >
                {busyAction === 'save_profile'
                  ? 'Tekshirilmoqda va saqlanmoqda...'
                  : 'Tekshirish va Saqlash'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Automation Settings */}
      {settings && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Kanalga avtomatik yuborish sozlamalari
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  key: 'enabled' as const,
                  title: 'Telegram integratsiyasi yoqilgan',
                  desc: "Fayllarni Telegram kanalga avtomatik arxivlash tizimini yoqish yoki vaqtincha to'xtatish.",
                },
                {
                  key: 'autoSendFiles' as const,
                  title: 'Fayllarni avtomatik kanalga yuborish',
                  desc: "Topshiriqqa biriktirilgan yoki xodim yuklagan/tahrirlagan har bir fayl to'liq ma'lumoti bilan darhol kanalga yuboriladi.",
                },
                {
                  key: 'autoRetryPending' as const,
                  title: 'Yuborilmay qolgan fayllarni avtomatik qayta urinish',
                  desc: "Tarmoq uzilishi sababli yuborilmay qolgan faol fayllarni har 15 daqiqada avtomatik qayta yuboradi.",
                },
              ] as const
            ).map((item) => {
              const checked = settings[item.key];
              const isBusy = busyAction === `setting_${item.key}`;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleToggleSetting(item.key)}
                  className={`text-left rounded-xl border p-3.5 transition-colors flex items-start justify-between gap-3 ${
                    checked
                      ? 'border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 mt-0.5 w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      checked
                        ? 'bg-blue-600 justify-end'
                        : 'bg-slate-300 dark:bg-slate-700 justify-start'
                    } ${isBusy ? 'opacity-60' : ''}`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Connected Bots & Channels List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Biriktirilgan Bot va Kanallar ({profiles.length + (data?.envConfigured ? 1 : 0)})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Xavfsizlik uchun bot tokenlari faqat serverda saqlanadi
          </span>
        </div>

        {profiles.length === 0 && !data?.envConfigured ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Hozircha birorta ham Telegram bot va kanal biriktirilmagan.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Yuqoridagi "Yangi bot va kanal biriktirish" tugmasi orqali bot tokeni va kanal ID sini qo'shing.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {profiles.map((p) => {
              const badge = STATUS_BADGE[p.lastStatus] || STATUS_BADGE.unchecked;
              const isDeleting = confirmDeleteId === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    p.isActive
                      ? 'border-blue-300 dark:border-blue-800 bg-blue-50/30 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {p.label}
                        </span>
                        {p.isActive && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-semibold">
                            Faol kanal
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        {p.isAdminInChannel && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Kanalda Admin</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                        <span>
                          Bot:{' '}
                          <strong className="font-mono text-slate-800 dark:text-slate-200">
                            {p.botUsername ? `@${p.botUsername}` : p.botName || '—'}
                          </strong>{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({p.tokenPreview})
                          </span>
                        </span>
                        <span>
                          Kanal:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {p.channelTitle || p.channelId}
                          </strong>{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            ({p.channelId})
                          </span>
                        </span>
                      </div>

                      {p.lastCheckedAt && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          Oxirgi tekshiruv: {formatDateTime(p.lastCheckedAt)}
                        </div>
                      )}

                      {p.lastError && (
                        <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-2.5 py-1.5 mt-1">
                          {p.lastError}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!p.isActive && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleActivate(p.id)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700"
                        >
                          Faollashtirish
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleCheckProfile(p.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>
                          {busyAction === `check_${p.id}` ? 'Tekshirilmoqda...' : 'Tekshirish'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleTestMessage(p.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Test</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => openEditForm(p)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Tahrirlash"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {!isDeleting ? (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title="O'chirish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleDeleteProfile(p.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                          >
                            O'chirish
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Bekor
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {data?.envConfigured && (
              <div
                className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  data.activeSource === 'env'
                    ? 'border-blue-300 dark:border-blue-800 bg-blue-50/30 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Tizim muhiti sozlamasi (Secrets / .env)
                    </span>
                    {data.activeSource === 'env' && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-semibold">
                        Faol kanal
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Token: {data.envTokenPreview} · Kanal: {data.envChannelId}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {data.activeSource !== 'env' && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleActivate('env')}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                    >
                      Bunga o'tish
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleCheckProfile('env')}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tekshirish</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleTestMessage('env')}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Test</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Delivery & Status Monitoring Logs */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Yuborishlar va holat jurnali ({filteredLogs.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kanalga yuborilgan fayllar va tekshiruv natijalari
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Barchasi' },
                { id: 'file', label: 'Fayllar' },
                { id: 'health', label: 'Tekshiruv/Test' },
                { id: 'error', label: 'Xatoliklar' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLogFilter(tab.id)}
                className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium transition-colors ${
                  logFilter === tab.id
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {(data?.logs?.length ?? 0) > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleClearLogs}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400"
              >
                Tozalash
              </button>
            )}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Tanlangan filtr bo'yicha jurnal yozuvlari hali mavjud emas.
          </div>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        log.status === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {log.status === 'success' ? 'Yuborildi' : 'Xatolik'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                      {LOG_KIND_LABEL[log.kind]}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {log.title}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {log.detail} · {log.actorName} ·{' '}
                    <span className="font-mono">{log.channelId}</span>
                    {log.telegramMessageId ? ` · Msg #${log.telegramMessageId}` : ''}
                  </div>
                  {log.error && (
                    <div className="text-[11px] text-red-600 dark:text-red-400">
                      Sabab: {log.error}
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums shrink-0">
                  {formatDateTime(log.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
