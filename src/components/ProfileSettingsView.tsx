import React, { useState } from 'react';
import {
  Bell,
  KeyRound,
  LogOut,
  Moon,
  Save,
  ShieldCheck,
  Sun,
  UserCircle2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, StaffMember } from '../types';
import { ROLE_LABELS } from '../utils/taskHelpers';
import { changeOwnPassword } from '../services/taskService';
import {
  isSoundEnabled,
  playTaskNotificationSound,
  setSoundEnabled,
} from '../utils/soundAlert';
import { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSettingsViewProps {
  currentUser: StaffMember;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    department: string;
    position: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void> | void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  currentUser,
  theme,
  onToggleTheme,
  onSaveProfile,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [department, setDepartment] = useState(currentUser.department);
  const [position, setPosition] = useState(currentUser.position);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(false);
    try {
      await onSaveProfile({ displayName, department, position });
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwError('Yangi parollar bir-biriga mos emas.');
      return;
    }
    setPwSaving(true);
    try {
      await changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Parolingiz muvaffaqiyatli yangilandi.');
      setTimeout(() => setPwMsg(null), 4000);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Parolni o'zgartirishda xatolik.");
    } finally {
      setPwSaving(false);
    }
  };

  const requestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) {
      playTaskNotificationSound('medium', true);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0">
              <UserCircle2 className="w-6 h-6 text-blue-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                {currentUser.displayName}
              </h2>
              <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <span className="font-mono">@{currentUser.username}</span> ·{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              Shaxsiy ma'lumotlaringiz saqlandi.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ism-sharif
            </label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Bo'lim
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.DEPARTMENT_MAX}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lavozim
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.POSITION_MAX}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saqlanmoqda...' : "Ma'lumotlarni yangilash"}</span>
          </button>
        </form>
      </div>

      {/* Password Change Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Parolni o'zgartirish</span>
        </div>

        <form onSubmit={handlePasswordChange} className="space-y-3">
          {pwError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {pwError}
            </div>
          )}
          {pwMsg && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {pwMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Joriy parol
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Yangi parol
              </label>
              <input
                type="password"
                required
                minLength={BLUEPRINT_LIMITS.PASSWORD_MIN}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Yangi parolni tasdiqlang
              </label>
              <input
                type="password"
                required
                minLength={BLUEPRINT_LIMITS.PASSWORD_MIN}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={pwSaving}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            <span>{pwSaving ? 'Yangilanmoqda...' : 'Parolni yangilash'}</span>
          </button>
        </form>
      </div>

      {/* Appearance, Sound Alerts & Notifications */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Kun/Tun rejimi, ovozli signal va xabarnomalar
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Qabul qilinmagan topshiriqlar har 30 daqiqada signal beradi, jarayondagi ishlar ham
              eslatib turiladi.
            </p>
          </div>
        </div>

        {/* Theme Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-blue-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <span>
              Interfeys ko'rinishi: <strong>{theme === 'dark' ? 'Tun rejimi' : 'Kun rejimi'}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? 'Kun rejimiga o‘tish' : 'Tun rejimiga o‘tish'}
          </button>
        </div>

        {/* Sound Alert Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            {soundOn ? (
              <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span>
              Ovozli bildirishnoma: <strong>{soundOn ? 'Yoqilgan' : "O'chirilgan"}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => playTaskNotificationSound('high', true)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Signalni tekshirish
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                soundOn
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
              }`}
            >
              {soundOn ? "O'chirish" : 'Yoqish'}
            </button>
          </div>
        </div>

        {notifPermission !== 'unsupported' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <Bell className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>
                Brauzer bildirishnomalari:{' '}
                <strong>
                  {notifPermission === 'granted'
                    ? 'Yoqilgan'
                    : notifPermission === 'denied'
                    ? 'Bloklangan'
                    : 'Yoqilmagan'}
                </strong>
              </span>
            </div>
            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={requestNotifications}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Bildirishnomalarni yoqish
              </button>
            )}
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => onSignOut()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-5 py-2.5 text-sm font-semibold text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Tizimdan chiqish</span>
          </button>
        </div>
      </div>
    </div>
  );
};
