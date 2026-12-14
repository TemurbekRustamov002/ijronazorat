import React, { useState } from 'react';
import {
  Building2,
  Edit3,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, Department, StaffMember, Task } from '../types';
import { getDeadlineMeta, ROLE_LABELS } from '../utils/taskHelpers';

interface DepartmentsViewProps {
  currentUser: StaffMember;
  departments: Department[];
  staffList: StaffMember[];
  tasks: Task[];
  onCreateDepartment: (input: {
    name: string;
    description: string;
    headMember: StaffMember | null;
  }) => Promise<void>;
  onUpdateDepartment: (
    dept: Department,
    input: {
      name: string;
      description: string;
      headMember: StaffMember | null;
      active: boolean;
      members: StaffMember[];
    }
  ) => Promise<void>;
  onDeleteDepartment: (deptId: string, members: StaffMember[]) => Promise<void>;
  onAssignStaff: (member: StaffMember, dept: Department | null) => Promise<void>;
}

export const DepartmentsView: React.FC<DepartmentsViewProps> = ({
  currentUser,
  departments,
  staffList,
  tasks,
  onCreateDepartment,
  onUpdateDepartment,
  onDeleteDepartment,
  onAssignStaff,
}) => {
  const canManageDepts =
    currentUser.role === 'super_admin' ||
    currentUser.role === 'admin' ||
    currentUser.role === 'director';
  const canDeleteDept =
    currentUser.role === 'super_admin' || currentUser.role === 'admin';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [headId, setHeadId] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [assignModalDept, setAssignModalDept] = useState<Department | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setEditingDept(null);
    setName('');
    setDescription('');
    setHeadId('');
    setActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setDescription(dept.description);
    setHeadId(dept.headId);
    setActive(dept.active);
    setError(null);
    setModalOpen(true);
  };

  const getDeptMembers = (dept: Department) =>
    staffList.filter(
      (s) => s.departmentId === dept.id || (!s.departmentId && s.department === dept.name)
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const headMember = staffList.find((s) => s.uid === headId) ?? null;

    try {
      if (editingDept) {
        await onUpdateDepartment(editingDept, {
          name,
          description,
          headMember,
          active,
          members: getDeptMembers(editingDept),
        });
      } else {
        await onCreateDepartment({ name, description, headMember });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-base">
            <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Tashkilot bo'limlari va tarkibi</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Yangi bo'limlar yarating, ularga bo'lim rahbari va xodimlarni biriktiring. Bo'lim
            kesimidagi topshiriqlar nazorati avtomatik yangilanadi.
          </p>
        </div>

        {canManageDepts && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Yangi bo'lim yaratish</span>
          </button>
        )}
      </div>

      {departments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Hali bo'limlar yaratilmagan
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Tashkilot tuzilmasini shakllantirish uchun birinchi bo'limni yarating va unga
            rahbar hamda xodimlarni biriktiring.
          </p>
          {canManageDepts && (
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" />
              <span>Birinchi bo'limni yaratish</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {departments.map((dept) => {
            const members = getDeptMembers(dept);
            const deptTasks = tasks.filter(
              (t) =>
                t.assigneeDepartmentId === dept.id ||
                (!t.assigneeDepartmentId && t.assigneeDepartment === dept.name)
            );
            const overdueCount = deptTasks.filter(
              (t) => getDeadlineMeta(t).state === 'overdue'
            ).length;
            const approvedCount = deptTasks.filter((t) => t.status === 'approved').length;

            return (
              <div
                key={dept.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {dept.name}
                        </h3>
                        {!dept.active && (
                          <span className="text-xs font-medium text-red-600 dark:text-red-400">
                            · Faol emas
                          </span>
                        )}
                      </div>
                      {dept.description && (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                          {dept.description}
                        </p>
                      )}
                    </div>

                    {canManageDepts && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(dept)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Bo'limni tahrirlash"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {canDeleteDept && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(confirmDeleteId === dept.id ? null : dept.id)
                            }
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                            aria-label="Bo'limni o'chirish"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {confirmDeleteId === dept.id && canDeleteDept && (
                    <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-800 dark:text-red-300 font-medium">
                        Bo'limni o'chirasizmi?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteDepartment(dept.id, members);
                            setConfirmDeleteId(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                        >
                          Ha
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        >
                          Yo'q
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400 mb-0.5">
                        Bo'lim rahbari
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="truncate">
                          {dept.headName || 'Tayinlanmagan'}
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400 mb-0.5">
                        Xodimlar va topshiriqlar
                      </div>
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {members.length} xodim · {deptTasks.length} topshiriq
                      </div>
                    </div>
                  </div>

                  {/* Members inline preview */}
                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>Biriktirilgan xodimlar:</span>
                    </div>
                    {members.length === 0 ? (
                      <p className="text-slate-400 dark:text-slate-500">
                        Hozircha xodim biriktirilmagan
                      </p>
                    ) : (
                      <p className="leading-relaxed">
                        {members.map((m) => m.displayName).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Bajarilgan: {approvedCount}
                    </span>
                    <span
                      className={
                        overdueCount > 0
                          ? 'text-red-700 dark:text-red-400 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      Kechikkan: {overdueCount}
                    </span>
                  </div>

                  {canManageDepts && (
                    <button
                      type="button"
                      onClick={() => setAssignModalDept(dept)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Xodimlarni biriktirish</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Department Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingDept ? "Bo'limni tahrirlash" : "Yangi bo'lim yaratish"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bo'lim nomi
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.DEPT_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Masalan: Moliya va buxgalteriya bo'limi"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bo'lim vazifalari (ixtiyoriy)
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.DEPT_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Bo'limning asosiy yo'nalishi..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bo'lim rahbarini biriktirish
                </label>
                <select
                  value={headId}
                  onChange={(e) => setHeadId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Hozircha tayinlanmagan</option>
                  {staffList
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.displayName} ({ROLE_LABELS[s.role]})
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Rahbar etib tanlangan oddiy xodim avtomatik ravishda Bo'lim rahbari
                  huquqiga ko'tariladi.
                </p>
              </div>

              {editingDept && (
                <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Bo'lim faol</span>
                </label>
              )}

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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

      {/* Assign Employees to Department Modal */}
      {assignModalDept && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {assignModalDept.name} — xodimlar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Xodimlarni ushbu bo'limga biriktiring yoki chiqaring
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalDept(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
              {staffList.map((member) => {
                const isInDept =
                  member.departmentId === assignModalDept.id ||
                  (!member.departmentId && member.department === assignModalDept.name);

                return (
                  <div
                    key={member.uid}
                    className="p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {member.displayName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {ROLE_LABELS[member.role]} · Hozir: {member.department || "Bo'lim yo'q"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAssignStaff(member, isInDept ? null : assignModalDept)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        isInDept
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-red-50 hover:text-red-700'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isInDept ? "Biriktirilgan (Chiqarish)" : "Bo'limga biriktirish"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
