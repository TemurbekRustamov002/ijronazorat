import React, { useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, Department, StaffMember, StaffRole, Task } from '../types';
import { getDeadlineMeta, ROLE_LABELS } from '../utils/taskHelpers';

interface StaffManagementViewProps {
  currentUser: StaffMember;
  staffList: StaffMember[];
  departments: Department[];
  tasks: Task[];
  onCreateStaff: (input: {
    displayName: string;
    username: string;
    password: string;
    phone: string;
    role: StaffRole;
    departmentId: string;
    department: string;
    position: string;
    active: boolean;
  }) => Promise<void>;
  onUpdateStaff: (
    targetUid: string,
    updates: {
      displayName: string;
      username?: string;
      newPassword?: string;
      role: StaffRole;
      departmentId: string;
      department: string;
      position: string;
      phone?: string;
      active: boolean;
    }
  ) => Promise<void>;
  onDeleteStaff: (member: StaffMember) => Promise<void>;
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export const StaffManagementView: React.FC<StaffManagementViewProps> = ({
  currentUser,
  staffList,
  departments,
  tasks,
  onCreateStaff,
  onUpdateStaff,
  onDeleteStaff,
}) => {
  const isSuperAdmin = currentUser.role === 'super_admin';
  const isStaffAdmin =
    isSuperAdmin || currentUser.role === 'admin' || currentUser.role === 'director';

  // Edit existing staff modal state
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [formState, setFormState] = useState({
    displayName: '',
    username: '',
    newPassword: '',
    role: 'employee' as StaffRole,
    departmentId: '',
    department: '',
    position: '',
    phone: '',
    active: true,
  });
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  // Create new staff modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    displayName: '',
    username: '',
    password: '',
    phone: '',
    role: 'employee' as StaffRole,
    departmentId: '',
    department: "Umumiy bo'lim",
    position: 'Mutaxassis',
    active: true,
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreateModal = () => {
    setError(null);
    setShowCreatePassword(true);
    setCreateForm({
      displayName: '',
      username: '',
      password: generateTempPassword(),
      phone: '',
      role: 'employee',
      departmentId: '',
      department: "Umumiy bo'lim",
      position: 'Mutaxassis',
      active: true,
    });
    setShowCreateModal(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onCreateStaff(createForm);
      setShowCreateModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xodim yaratishda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (member: StaffMember) => {
    setError(null);
    setConfirmDeleteUid(null);
    setShowEditPassword(false);
    setEditingMember(member);
    setFormState({
      displayName: member.displayName,
      username: member.username || '',
      newPassword: '',
      role: member.role,
      departmentId: member.departmentId || '',
      department: member.department,
      position: member.position,
      phone: member.phone || '',
      active: member.active,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdateStaff(editingMember.uid, {
        displayName: formState.displayName,
        username: formState.username,
        newPassword: formState.newPassword.trim() || undefined,
        role: formState.role,
        departmentId: formState.departmentId,
        department: formState.department,
        position: formState.position,
        phone: formState.phone,
        active: formState.active,
      });
      setEditingMember(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (member: StaffMember) => {
    setSaving(true);
    setError(null);
    try {
      await onDeleteStaff(member);
      setConfirmDeleteUid(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xodimni o'chirishda xatolik.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Tashkilot xodimlari, login va rollar</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isStaffAdmin
              ? "Xodimlar uchun shaxsiy login va parol yarating, ularni bo'limlarga biriktiring hamda parollarini tahrirlang. Havola yoki email orqali ro'yxatdan o'tish talab qilinmaydi."
              : "Siz faol xodimlarga topshiriq biriktirishingiz mumkin."}
          </p>
        </div>

        {isStaffAdmin && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Yangi xodim yaratish</span>
            </button>
          </div>
        )}
      </div>

      {error && !editingMember && !showCreateModal && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Xodim va login</th>
                <th className="py-3 px-4">Roli</th>
                <th className="py-3 px-4">Bo'lim / Lavozim</th>
                <th className="py-3 px-4 text-right">Jami</th>
                <th className="py-3 px-4 text-right">Qabul qilinmagan</th>
                <th className="py-3 px-4 text-right">Muddati o'tgan</th>
                <th className="py-3 px-4 text-right">Bajarilgan</th>
                {isStaffAdmin && <th className="py-3 px-4 text-right">Boshqarish</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {staffList.map((member) => {
                const memberTasks = tasks.filter((t) => t.assigneeId === member.uid);
                const unaccepted = memberTasks.filter((t) => t.status === 'new').length;
                const overdue = memberTasks.filter(
                  (t) => getDeadlineMeta(t).state === 'overdue'
                ).length;
                const done = memberTasks.filter((t) => t.status === 'approved').length;
                const canEditThisMember =
                  isSuperAdmin || (isStaffAdmin && member.role !== 'super_admin');
                const canDeleteThisMember =
                  member.uid !== currentUser.uid &&
                  (isSuperAdmin || (isStaffAdmin && member.role !== 'super_admin'));

                return (
                  <tr key={member.uid} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {member.displayName}
                        {member.uid === currentUser.uid ? ' (Siz)' : ''}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        @{member.username}
                        {member.phone ? ` · ${member.phone}` : ''}
                      </div>
                      {!member.active && (
                        <div className="text-xs text-red-600 dark:text-red-400 mt-0.5">Faol emas</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {member.role === 'super_admin' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        ) : member.role === 'admin' ? (
                          <UserCog className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        ) : member.role === 'director' ? (
                          <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        )}
                        <span>{ROLE_LABELS[member.role]}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {member.department || '—'} · {member.position || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {memberTasks.length}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 font-semibold">
                      {unaccepted}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700 dark:text-red-400 font-semibold">
                      {overdue}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      {done}
                    </td>
                    {isStaffAdmin && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEditThisMember && (
                            <button
                              type="button"
                              onClick={() => openEditor(member)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Login / Tahrirlash</span>
                            </button>
                          )}
                          {canDeleteThisMember && confirmDeleteUid !== member.uid && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(member.uid)}
                              title="Xodimni o'chirish"
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {confirmDeleteUid === member.uid && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleDelete(member)}
                                className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                              >
                                O'chirish
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                              >
                                Bekor
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {staffList.map((member) => {
            const memberTasks = tasks.filter((t) => t.assigneeId === member.uid);
            const unaccepted = memberTasks.filter((t) => t.status === 'new').length;
            const overdue = memberTasks.filter(
              (t) => getDeadlineMeta(t).state === 'overdue'
            ).length;
            const done = memberTasks.filter((t) => t.status === 'approved').length;
            const canEditThisMember =
              isSuperAdmin || (isStaffAdmin && member.role !== 'super_admin');
            const canDeleteThisMember =
              member.uid !== currentUser.uid &&
              (isSuperAdmin || (isStaffAdmin && member.role !== 'super_admin'));

            return (
              <div key={member.uid} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {member.displayName}
                      {member.uid === currentUser.uid ? ' (Siz)' : ''}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      @{member.username}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {ROLE_LABELS[member.role]} · {member.department || "Bo'lim yo'q"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {canEditThisMember && (
                      <button
                        type="button"
                        onClick={() => openEditor(member)}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        Tahrirlash
                      </button>
                    )}
                    {canDeleteThisMember && (
                      <button
                        type="button"
                        onClick={() =>
                          confirmDeleteUid === member.uid
                            ? handleDelete(member)
                            : setConfirmDeleteUid(member.uid)
                        }
                        className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium ${
                          confirmDeleteUid === member.uid
                            ? 'bg-red-600 text-white'
                            : 'text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900'
                        }`}
                      >
                        {confirmDeleteUid === member.uid ? 'Tasdiqlash' : <Trash2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  <span>Jami: {memberTasks.length}</span>
                  <span className="text-blue-700 dark:text-blue-400">Yangi: {unaccepted}</span>
                  <span className="text-red-700 dark:text-red-400">Kechikkan: {overdue}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">Bajarilgan: {done}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Staff Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Yangi xodim va login-parol yaratish
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ism-sharifi (majburiy)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                    value={createForm.displayName}
                    onChange={(e) => setCreateForm({ ...createForm, displayName: e.target.value })}
                    placeholder="Masalan: Azizbek Karimov"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Telefon raqami (ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="+998 90 123 45 67"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-3">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Tizimga kirish ma'lumotlari</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Login (lotin harf/raqam)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.USERNAME_MIN}
                      maxLength={BLUEPRINT_LIMITS.USERNAME_MAX}
                      value={createForm.username}
                      onChange={(e) =>
                        setCreateForm({
                          ...createForm,
                          username: e.target.value.toLowerCase().replace(/\s+/g, ''),
                        })
                      }
                      placeholder="a.karimov"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Parol (kamida 4 ta belgi)
                    </label>
                    <div className="relative flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <input
                          type={showCreatePassword ? 'text' : 'password'}
                          required
                          minLength={BLUEPRINT_LIMITS.PASSWORD_MIN}
                          maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                          value={createForm.password}
                          onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-9 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCreatePassword((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                          aria-label="Parolni ko'rsatish"
                        >
                          {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCreateForm({ ...createForm, password: generateTempPassword() })
                        }
                        title="Tasodifiy parol yaratish"
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tashkilotdagi roli
                </label>
                <select
                  value={createForm.role}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, role: e.target.value as StaffRole })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="employee">Xodim (faqat o'z topshiriqlarini ko'radi)</option>
                  <option value="manager">Bo'lim rahbari / Mas'ul (topshiriq beradi va tekshiradi)</option>
                  <option value="admin">
                    Bo'lim va xodimlar admini (xodim, login-parol va bo'limlarni boshqaradi)
                  </option>
                  <option value="director">Tashkilot rahbari (tashkilot nazorati)</option>
                  {isSuperAdmin && (
                    <option value="super_admin">Super Admin (cheksiz barcha huquqlar)</option>
                  )}
                </select>
              </div>

              {departments.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bo'limga biriktirish
                  </label>
                  <select
                    value={createForm.departmentId}
                    onChange={(e) => {
                      const deptId = e.target.value;
                      const chosen = departments.find((d) => d.id === deptId);
                      setCreateForm({
                        ...createForm,
                        departmentId: deptId,
                        department: chosen ? chosen.name : "Umumiy bo'lim",
                      });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Bo'lim tanlanmagan (Umumiy)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bo'lim nomi
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.DEPARTMENT_MAX}
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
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
                    value={createForm.position}
                    onChange={(e) => setCreateForm({ ...createForm, position: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 pt-1">
                <input
                  type="checkbox"
                  checked={createForm.active}
                  onChange={(e) => setCreateForm({ ...createForm, active: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>Xodim faol (darhol tizimga kirishi mumkin)</span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Yaratilmoqda...' : 'Xodimni yaratish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role, Login & Password Edit Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Xodim ma'lumotlari, login va paroli
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ism-sharifi
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                    value={formState.displayName}
                    onChange={(e) => setFormState({ ...formState, displayName: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Telefon
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                    value={formState.phone}
                    onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Login
                    </label>
                    <input
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.USERNAME_MIN}
                      maxLength={BLUEPRINT_LIMITS.USERNAME_MAX}
                      value={formState.username}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          username: e.target.value.toLowerCase().replace(/\s+/g, ''),
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Yangi parol (ixtiyoriy)
                    </label>
                    <div className="relative flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <input
                          type={showEditPassword ? 'text' : 'password'}
                          minLength={formState.newPassword ? BLUEPRINT_LIMITS.PASSWORD_MIN : undefined}
                          maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                          value={formState.newPassword}
                          onChange={(e) => setFormState({ ...formState, newPassword: e.target.value })}
                          placeholder="O'zgartirmaslik uchun bo'sh"
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-9 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPassword((v) => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                          aria-label="Parolni ko'rsatish"
                        >
                          {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEditPassword(true);
                          setFormState({ ...formState, newPassword: generateTempPassword() });
                        }}
                        title="Yangi parol yaratish"
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tashkilotdagi roli
                </label>
                <select
                  value={formState.role}
                  onChange={(e) =>
                    setFormState({ ...formState, role: e.target.value as StaffRole })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="employee">Xodim (faqat o'z topshiriqlarini ko'radi)</option>
                  <option value="manager">Bo'lim rahbari / Mas'ul (topshiriq beradi va tekshiradi)</option>
                  <option value="admin">
                    Bo'lim va xodimlar admini (xodim, login-parol va bo'limlarni boshqaradi)
                  </option>
                  <option value="director">Tashkilot rahbari (tashkilot nazorati)</option>
                  {isSuperAdmin && (
                    <option value="super_admin">Super Admin (cheksiz barcha huquqlar)</option>
                  )}
                </select>
              </div>

              {departments.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Biriktirilgan bo'lim
                  </label>
                  <select
                    value={formState.departmentId}
                    onChange={(e) => {
                      const deptId = e.target.value;
                      const chosen = departments.find((d) => d.id === deptId);
                      setFormState({
                        ...formState,
                        departmentId: deptId,
                        department: chosen ? chosen.name : "Umumiy bo'lim",
                      });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Bo'lim tanlanmagan (Umumiy)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bo'lim nomi
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.DEPARTMENT_MAX}
                    value={formState.department}
                    onChange={(e) => setFormState({ ...formState, department: e.target.value })}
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
                    value={formState.position}
                    onChange={(e) => setFormState({ ...formState, position: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {editingMember.uid !== currentUser.uid && (
                <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 pt-1">
                  <input
                    type="checkbox"
                    checked={formState.active}
                    onChange={(e) => setFormState({ ...formState, active: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Xodim faol (tizimga kirishi mumkin)</span>
                </label>
              )}

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
