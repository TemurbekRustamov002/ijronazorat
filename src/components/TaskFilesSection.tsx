import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Download,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { FileCategory, StaffMember, Task, TaskFile } from '../types';
import {
  downloadTaskFile,
  formatBytes,
  formatRemainingTtl,
  validateUploadFileSize,
} from '../utils/fileCodec';
import {
  createBlankTaskFile,
  deleteTaskFile,
  fetchTaskFileContent,
  fetchTaskFiles,
  uploadTaskFile,
} from '../services/fileService';
import { formatShortDate } from '../utils/taskHelpers';

interface TaskFilesSectionProps {
  task: Task;
  currentUser: StaffMember;
  refreshTrigger?: number;
  telegramConfigured?: boolean;
  onOpenFile: (file: TaskFile, canEdit: boolean) => void;
  onNotify?: (message: string) => void;
  onFilesChanged?: () => void;
}

const ACCEPTED_EXTENSIONS =
  '.docx,.doc,.xlsx,.xls,.csv,.pdf,.txt,.md,.json,.xml,.png,.jpg,.jpeg,.webp,.gif,.svg';

export const TaskFilesSection: React.FC<TaskFilesSectionProps> = ({
  task,
  currentUser,
  refreshTrigger = 0,
  telegramConfigured = false,
  onOpenFile,
  onNotify,
  onFilesChanged,
}) => {
  const [files, setFiles] = useState<TaskFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Inline quick-create file state
  const [creatingKind, setCreatingKind] = useState<'document' | 'spreadsheet' | 'text' | null>(
    null
  );
  const [newFileTitle, setNewFileTitle] = useState('');
  const [targetCategory, setTargetCategory] = useState<FileCategory>('result');

  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const resultInputRef = useRef<HTMLInputElement | null>(null);

  const isDirector =
    currentUser.role === 'director' || currentUser.role === 'super_admin';
  const isAssigner = task.assignerId === currentUser.uid;
  const isAssignee = task.assigneeId === currentUser.uid;

  const canUploadAttachment = isDirector || isAssigner;
  const canUploadResult =
    (isAssignee || isDirector || isAssigner) && (task.status !== 'approved' || isDirector);
  const canEditFiles = task.status !== 'approved' || isDirector;

  const loadFiles = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const list = await fetchTaskFiles(task.id);
      setFiles(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fayllarni yuklashda xatolik.');
    } finally {
      setLoading(false);
    }
  }, [task.id]);

  useEffect(() => {
    setError(null);
    setCreatingKind(null);
    setConfirmDeleteId(null);
    loadFiles(true);
  }, [task.id, loadFiles]);

  useEffect(() => {
    if (refreshTrigger > 0) {
      loadFiles(false);
    }
  }, [refreshTrigger, loadFiles]);

  const attachmentFiles = files.filter((f) => f.category === 'attachment');
  const resultFiles = files.filter((f) => f.category === 'result');

  const handleUploadChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    category: FileCategory
  ) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    setError(null);
    setBusy(true);
    try {
      let archivedCount = 0;
      for (const rawFile of selected) {
        validateUploadFileSize(rawFile);
        const saved = await uploadTaskFile(task.id, category, rawFile);
        if (saved.telegramArchived) archivedCount += 1;
      }
      await loadFiles(false);
      onFilesChanged?.();
      const suffix =
        archivedCount > 0 ? ' va Telegram kanalga yuborildi' : '';
      onNotify?.(
        selected.length === 1
          ? `"${selected[0].name}" yuklandi${suffix}`
          : `${selected.length} ta fayl yuklandi${suffix}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylni yuklashda xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBlank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatingKind) return;
    setError(null);
    setBusy(true);
    try {
      const title =
        newFileTitle.trim() ||
        (creatingKind === 'document'
          ? 'Hisobot_hujjat'
          : creatingKind === 'spreadsheet'
          ? 'Hisob_jadvali'
          : 'Ijro_izohi');
      const created = await createBlankTaskFile(task.id, targetCategory, creatingKind, title);
      setCreatingKind(null);
      setNewFileTitle('');
      await loadFiles(false);
      onFilesChanged?.();
      onNotify?.(
        created.telegramArchived
          ? `"${created.name}" yaratildi va Telegram kanalga yuborildi`
          : `"${created.name}" yaratildi`
      );
      onOpenFile(created, canEditFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yangi fayl yaratishda xatolik.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenInBrowser = async (f: TaskFile) => {
    setError(null);
    setOpeningFileId(f.id);
    try {
      const hydrated = await fetchTaskFileContent(f.id);
      onOpenFile(hydrated, canEditFiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylni ochishda xatolik yuz berdi.');
    } finally {
      setOpeningFileId(null);
    }
  };

  const handleDownload = async (f: TaskFile) => {
    setError(null);
    try {
      await downloadTaskFile(f);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylni yuklab olishda xatolik.');
    }
  };

  const handleDelete = async (file: TaskFile) => {
    setError(null);
    setBusy(true);
    try {
      await deleteTaskFile(file.id);
      setConfirmDeleteId(null);
      await loadFiles(false);
      onFilesChanged?.();
      onNotify?.(`"${file.name}" o'chirildi`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Faylni o'chirishda xatolik.");
    } finally {
      setBusy(false);
    }
  };

  const canDeleteFile = (f: TaskFile) =>
    isDirector ||
    isAssigner ||
    (f.uploadedById === currentUser.uid &&
      f.category === 'result' &&
      task.status !== 'approved');

  const renderFileIcon = (f: TaskFile) => {
    if (f.editorKind === 'spreadsheet') {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    }
    if (f.editorKind === 'image') {
      return <ImageIcon className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />;
    }
    if (f.editorKind === 'pdf') {
      return <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
  };

  const renderFileList = (list: TaskFile[], emptyLabel: string) => {
    if (loading) {
      return (
        <div className="text-xs text-slate-400 dark:text-slate-500 py-2">
          Fayllar yuklanmoqda...
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {list.map((f) => {
          const isDeleting = confirmDeleteId === f.id;
          const isOpening = openingFileId === f.id;
          return (
            <div
              key={f.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <button
                type="button"
                disabled={isOpening}
                onClick={() => handleOpenInBrowser(f)}
                className="flex items-start gap-2.5 min-w-0 text-left flex-1 group"
              >
                <div className="mt-0.5">{renderFileIcon(f)}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                    {f.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                    v{f.version} · {formatBytes(f.sizeBytes)} · {f.lastEditedByName} ·{' '}
                    {formatShortDate(f.updatedAt || f.createdAt)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] mt-0.5">
                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>Serverda: {formatRemainingTtl(f.expiresAt)}</span>
                    </span>
                    {f.telegramArchived ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <Send className="w-3 h-3" />
                        <span>Telegram kanalga arxivlangan</span>
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">
                        {telegramConfigured ? 'Telegram arxiviga yuborilmagan' : 'Telegram sozlanmagan'}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isOpening}
                  onClick={() => handleOpenInBrowser(f)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-60"
                >
                  {isOpening ? (
                    <span>Ochilmoqda...</span>
                  ) : canEditFiles ? (
                    <>
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Ochish / Tahrirlash</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>O'qish</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(f)}
                  title="Yuklab olish"
                  aria-label={`${f.name} faylini yuklab olish`}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                {canDeleteFile(f) && !isDeleting && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(f.id)}
                    title="O'chirish"
                    aria-label={`${f.name} faylini o'chirish`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}

                {isDeleting && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(f)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700"
                    >
                      O'chirish
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      Bekor
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Hujjatlar va natija fayllari (Brauzerda ochish va tahrirlash)
          </h3>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          Maks. 20 MB · 5 kun saqlanadi · Telegram kanal arxivi
        </span>
      </div>

      {!telegramConfigured && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
          Telegram kanal arxivi hozircha ulanmagan yoki o‘chirilgan: yuklangan fayllar serverda 5 kun saqlanadi.
          {currentUser.role === 'super_admin'
            ? ' Avtomatik arxivlashni yoqish uchun chap menyudagi "Telegram Bot" bo‘limidan bot va kanal biriktiring.'
            : ' Avtomatik arxivlashni Super Admin "Telegram Bot" bo‘limi orqali yoqadi.'}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Quick Create Blank Document / Sheet / Text */}
      {(canUploadAttachment || canUploadResult) && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTargetCategory(
                canUploadResult && isAssignee
                  ? 'result'
                  : canUploadAttachment
                  ? 'attachment'
                  : 'result'
              );
              setCreatingKind('document');
              setNewFileTitle('');
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>+ Word hujjat</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTargetCategory(
                canUploadResult && isAssignee
                  ? 'result'
                  : canUploadAttachment
                  ? 'attachment'
                  : 'result'
              );
              setCreatingKind('spreadsheet');
              setNewFileTitle('');
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>+ Excel jadval</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTargetCategory(
                canUploadResult && isAssignee
                  ? 'result'
                  : canUploadAttachment
                  ? 'attachment'
                  : 'result'
              );
              setCreatingKind('text');
              setNewFileTitle('');
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>+ Matn fayl</span>
          </button>
        </div>
      )}

      {/* Inline Blank File Name Prompt */}
      {creatingKind && (
        <form
          onSubmit={handleCreateBlank}
          className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 p-3 space-y-2.5"
        >
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Yangi{' '}
            {creatingKind === 'document'
              ? 'Word (.doc)'
              : creatingKind === 'spreadsheet'
              ? 'Excel (.xlsx)'
              : 'matn (.txt)'}{' '}
            fayli yaratish
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newFileTitle}
              onChange={(e) => setNewFileTitle(e.target.value)}
              placeholder="Fayl nomini kiriting (masalan: Choraklik_hisobot)"
              className="flex-1 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              autoFocus
            />
            {canUploadAttachment && canUploadResult && (
              <select
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value as FileCategory)}
                className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="result">Natija fayli sifatida</option>
                <option value="attachment">Topshiriq fayli sifatida</option>
              </select>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[36px] px-3.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              {busy ? 'Yaratilmoqda...' : 'Yaratish va ochish'}
            </button>
            <button
              type="button"
              onClick={() => setCreatingKind(null)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
            >
              Bekor
            </button>
          </div>
        </form>
      )}

      {/* Group 1: Task Attachment Files */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Topshiriqqa biriktirilgan fayllar ({attachmentFiles.length})
          </span>
          {canUploadAttachment && (
            <>
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                accept={ACCEPTED_EXTENSIONS}
                onChange={(e) => handleUploadChange(e, 'attachment')}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => attachmentInputRef.current?.click()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Topshiriq fayli yuklash</span>
              </button>
            </>
          )}
        </div>
        {renderFileList(attachmentFiles, 'Topshiriqqa fayl biriktirilmagan.')}
      </div>

      {/* Group 2: Employee Result Files */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Xodim yuklagan natija fayllari ({resultFiles.length})
          </span>
          {canUploadResult && (
            <>
              <input
                ref={resultInputRef}
                type="file"
                multiple
                accept={ACCEPTED_EXTENSIONS}
                onChange={(e) => handleUploadChange(e, 'result')}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => resultInputRef.current?.click()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Natija fayli yuklash</span>
              </button>
            </>
          )}
        </div>
        {renderFileList(resultFiles, 'Hali natija fayllari yuklanmagan.')}
      </div>
    </div>
  );
};
