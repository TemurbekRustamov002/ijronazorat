import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Download,
  Eraser,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Pencil,
  PenTool,
  Plus,
  Save,
  Square,
  Trash2,
  Underline,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, StaffMember, TaskFile } from '../types';
import {
  base64ToUint8Array,
  downloadTaskFile,
  exportDocumentContentToPdf,
  formatBytes,
  parseSpreadsheetFromTaskFile,
  sanitizeDocumentHtml,
  serializeSpreadsheetToBase64,
  serializeSpreadsheetToCsv,
  SpreadsheetSheetData,
} from '../utils/fileCodec';
import { saveEditedTaskFile } from '../services/fileService';
import { formatDateTime } from '../utils/taskHelpers';

interface FileViewerEditorModalProps {
  file: TaskFile | null;
  canEdit: boolean;
  currentUser: StaffMember;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function getColumnLetter(idx: number): string {
  let n = idx;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export const FileViewerEditorModal: React.FC<FileViewerEditorModalProps> = ({
  file,
  canEdit,
  currentUser,
  onClose,
  onSaved,
}) => {
  const [editedName, setEditedName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Document & Text state
  const [viewMode, setViewMode] = useState<'edit' | 'read'>('read');
  const [docHtml, setDocHtml] = useState('');
  const [plainText, setPlainText] = useState('');
  const docEditorRef = useRef<HTMLDivElement | null>(null);

  // Spreadsheet state
  const [sheets, setSheets] = useState<SpreadsheetSheetData[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [sheetLoading, setSheetLoading] = useState(false);

  // PDF Blob URL state
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Image viewer & Canvas annotation state
  const [imageZoom, setImageZoom] = useState(1);
  const [annotateMode, setAnnotateMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#ef4444');
  const [drawTool, setDrawTool] = useState<'pen' | 'rect'>('pen');
  const [hasImageAnnotation, setHasImageAnnotation] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    snapshot: ImageData | null;
  }>({ active: false, startX: 0, startY: 0, snapshot: null });

  // Initialize editor state when file opens or updates version
  useEffect(() => {
    if (!file) return;
    setError(null);
    setEditedName(file.name);
    setViewMode(canEdit && file.editorKind !== 'pdf' && file.editorKind !== 'image' ? 'edit' : 'read');
    setImageZoom(1);
    setAnnotateMode(false);
    setHasImageAnnotation(false);

    if (file.editorKind === 'document') {
      const initialHtml = file.textContent
        ? sanitizeDocumentHtml(file.textContent)
        : `<p><em>Ushbu hujjatni brauzerda tahrirlashni boshlashingiz mumkin.</em></p>`;
      setDocHtml(initialHtml);
    } else if (file.editorKind === 'text') {
      setPlainText(file.textContent || '');
    } else if (file.editorKind === 'spreadsheet') {
      setSheetLoading(true);
      setActiveSheetIdx(0);
      parseSpreadsheetFromTaskFile(file)
        .then((parsed) => {
          setSheets(parsed);
        })
        .catch((err) => {
          setError(
            err instanceof Error ? err.message : "Jadvalni o'qishda xatolik yuz berdi."
          );
          setSheets([{ name: 'Jadval', rows: [['', '', '']] }]);
        })
        .finally(() => setSheetLoading(false));
    }
  }, [file?.id, file?.version, canEdit]);

  // Sync contentEditable DOM when switching to edit mode or opening a new document
  useEffect(() => {
    if (file?.editorKind === 'document' && viewMode === 'edit' && docEditorRef.current) {
      if (docEditorRef.current.innerHTML !== docHtml) {
        docEditorRef.current.innerHTML = docHtml;
      }
    }
  }, [file?.id, file?.version, viewMode]);

  // Create & cleanup Blob URL for PDF files
  useEffect(() => {
    if (!file || file.editorKind !== 'pdf' || !file.dataBase64) {
      setPdfBlobUrl(null);
      return;
    }
    const bytes = base64ToUint8Array(file.dataBase64);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    setPdfBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file?.id, file?.version, file?.dataBase64]);

  // Initialize annotation canvas when entering annotateMode
  const imageDataUrl = useMemo(() => {
    if (!file || file.editorKind !== 'image' || !file.dataBase64) return '';
    return `data:${file.mimeType};base64,${file.dataBase64}`;
  }, [file]);

  const loadOriginalImageToCanvas = () => {
    if (!canvasRef.current || !imageDataUrl) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      let width = img.naturalWidth || 800;
      let height = img.naturalHeight || 600;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      setHasImageAnnotation(false);
    };
    img.src = imageDataUrl;
  };

  useEffect(() => {
    if (annotateMode && file?.editorKind === 'image') {
      loadOriginalImageToCanvas();
    }
  }, [annotateMode, imageDataUrl]);

  if (!file) return null;

  const currentSheet = sheets[activeSheetIdx] || { name: 'Jadval', rows: [['']] };

  const execFormatCommand = (command: string, value?: string) => {
    if (!canEdit) return;
    docEditorRef.current?.focus();
    document.execCommand(command, false, value);
    if (docEditorRef.current) {
      setDocHtml(sanitizeDocumentHtml(docEditorRef.current.innerHTML));
    }
  };

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        const nextRows = sheet.rows.map((r, rI) => {
          if (rI !== rowIdx) return r;
          const copy = [...r];
          copy[colIdx] = value;
          return copy;
        });
        return { ...sheet, rows: nextRows };
      })
    );
  };

  const addSpreadsheetRow = () => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        const cols = Math.max(...sheet.rows.map((r) => r.length), 3);
        return {
          ...sheet,
          rows: [...sheet.rows, Array.from({ length: cols }, () => '')],
        };
      })
    );
  };

  const addSpreadsheetColumn = () => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        return {
          ...sheet,
          rows: sheet.rows.map((r) => [...r, '']),
        };
      })
    );
  };

  const removeSpreadsheetRow = (rowIdx: number) => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx || sheet.rows.length <= 1) return sheet;
        return {
          ...sheet,
          rows: sheet.rows.filter((_, i) => i !== rowIdx),
        };
      })
    );
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canEdit || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    drawingRef.current = {
      active: true,
      startX: pt.x,
      startY: pt.y,
      snapshot:
        drawTool === 'rect'
          ? ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height)
          : null,
    };
    if (drawTool === 'pen') {
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = Math.max(3, Math.round(canvasRef.current.width / 240));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    if (drawTool === 'pen') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      setHasImageAnnotation(true);
    } else if (drawingRef.current.snapshot) {
      ctx.putImageData(drawingRef.current.snapshot, 0, 0);
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = Math.max(3, Math.round(canvasRef.current.width / 220));
      ctx.strokeRect(
        drawingRef.current.startX,
        drawingRef.current.startY,
        pt.x - drawingRef.current.startX,
        pt.y - drawingRef.current.startY
      );
      setHasImageAnnotation(true);
    }
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current.active = false;
    drawingRef.current.snapshot = null;
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setError(null);
    const trimmedName = editedName.trim() || file.name;
    setSaving(true);

    try {
      if (file.editorKind === 'document') {
        const rawHtml =
          viewMode === 'edit' && docEditorRef.current
            ? docEditorRef.current.innerHTML
            : docHtml;
        const cleanHtml = sanitizeDocumentHtml(rawHtml);
        if (cleanHtml.length > BLUEPRINT_LIMITS.FILE_TEXT_MAX) {
          throw new Error("Hujjat matni hajmi ruxsat etilgan chegaradan oshdi.");
        }
        const finalName = trimmedName.toLowerCase().endsWith('.docx')
          ? trimmedName.slice(0, -5) + '.doc'
          : trimmedName;
        await saveEditedTaskFile(file, {
          name: finalName,
          mimeType: 'application/msword',
          editorKind: 'document',
          textContent: cleanHtml,
          dataBase64: '',
          sizeBytes: new Blob([cleanHtml]).size,
        });
      } else if (file.editorKind === 'text') {
        if (plainText.length > BLUEPRINT_LIMITS.FILE_TEXT_MAX) {
          throw new Error("Matn hajmi ruxsat etilgan chegaradan oshdi.");
        }
        await saveEditedTaskFile(file, {
          name: trimmedName,
          mimeType: file.mimeType,
          editorKind: 'text',
          textContent: plainText,
          dataBase64: '',
          sizeBytes: new Blob([plainText]).size,
        });
      } else if (file.editorKind === 'spreadsheet') {
        const isCsv = trimmedName.toLowerCase().endsWith('.csv');
        if (isCsv) {
          const csv = serializeSpreadsheetToCsv(sheets[0]?.rows || [['']]);
          if (csv.length > BLUEPRINT_LIMITS.FILE_TEXT_MAX) {
            throw new Error("CSV jadval hajmi ruxsat etilgan chegaradan oshdi.");
          }
          await saveEditedTaskFile(file, {
            name: trimmedName,
            mimeType: 'text/csv',
            editorKind: 'spreadsheet',
            textContent: csv,
            dataBase64: '',
            sizeBytes: new Blob([csv]).size,
          });
        } else {
          const { base64, sizeBytes } = await serializeSpreadsheetToBase64(sheets);
          if (sizeBytes > BLUEPRINT_LIMITS.MAX_UPLOAD_BYTES) {
            throw new Error("Excel jadval hajmi ruxsat etilgan chegaradan (20 MB) oshdi.");
          }
          await saveEditedTaskFile(file, {
            name: trimmedName,
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            editorKind: 'spreadsheet',
            textContent: '',
            dataBase64: base64,
            sizeBytes,
          });
        }
      } else if (file.editorKind === 'image') {
        if (annotateMode && hasImageAnnotation && canvasRef.current) {
          let dataUrl = canvasRef.current.toDataURL('image/png');
          let base64 = dataUrl.split(',')[1] || '';
          let mimeType = 'image/png';
          if (Math.round((base64.length * 3) / 4) > BLUEPRINT_LIMITS.MAX_UPLOAD_BYTES) {
            dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.85);
            base64 = dataUrl.split(',')[1] || '';
            mimeType = 'image/jpeg';
          }
          const approxBytes = Math.round((base64.length * 3) / 4);
          if (approxBytes > BLUEPRINT_LIMITS.MAX_UPLOAD_BYTES) {
            throw new Error("Belgilangan rasm hajmi juda katta (20 MB gacha).");
          }
          await saveEditedTaskFile(file, {
            name: trimmedName,
            mimeType,
            editorKind: 'image',
            textContent: '',
            dataBase64: base64,
            sizeBytes: approxBytes,
          });
        } else {
          await saveEditedTaskFile(file, {
            name: trimmedName,
            mimeType: file.mimeType,
            editorKind: 'image',
            textContent: file.textContent,
            dataBase64: file.dataBase64,
            sizeBytes: file.sizeBytes,
          });
        }
      } else {
        // PDF metadata / rename save
        await saveEditedTaskFile(file, {
          name: trimmedName,
          mimeType: file.mimeType,
          editorKind: 'pdf',
          textContent: file.textContent,
          dataBase64: file.dataBase64,
          sizeBytes: file.sizeBytes,
        });
      }

      onSaved(`"${trimmedName}" fayli saqlandi (v${file.version + 1})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Faylni saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const maxColCount = Math.max(...currentSheet.rows.map((r) => r.length), 1);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full h-full sm:h-[92vh] sm:max-w-6xl bg-white dark:bg-slate-900 sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0">
              {file.editorKind === 'spreadsheet' ? (
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              ) : file.editorKind === 'image' ? (
                <ImageIcon className="w-4 h-4 text-violet-400" />
              ) : (
                <FileText className="w-4 h-4 text-blue-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              {canEdit ? (
                <input
                  type="text"
                  value={editedName}
                  maxLength={BLUEPRINT_LIMITS.FILE_NAME_MAX}
                  onChange={(e) => setEditedName(e.target.value)}
                  aria-label="Fayl nomi"
                  className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              ) : (
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {file.name}
                </h2>
              )}
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
                v{file.version} · {formatBytes(file.sizeBytes)} · Oxirgi tahrir:{' '}
                {file.lastEditedByName} ({formatDateTime(file.updatedAt)})
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(file.editorKind === 'document' || file.editorKind === 'text') && (
              <button
                type="button"
                onClick={() => {
                  const content =
                    file.editorKind === 'document'
                      ? viewMode === 'edit' && docEditorRef.current
                        ? docEditorRef.current.innerHTML
                        : docHtml
                      : plainText;
                  exportDocumentContentToPdf(editedName || file.name, content);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span className="hidden sm:inline">PDFga eksport</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadTaskFile(file)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Yuklab olish</span>
            </button>

            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saqlanmoqda...' : 'Saqlash'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              aria-label="Yopish"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-4 sm:mx-6 mt-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-2.5 text-xs sm:text-sm text-red-700 dark:text-red-300 shrink-0">
            {error}
          </div>
        )}

        {/* Editor Sub-Toolbars */}
        {file.editorKind === 'document' && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1">
              {canEdit && viewMode === 'edit' && (
                <>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('bold')}
                    title="Qalin (Bold)"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('italic')}
                    title="Kursiv (Italic)"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('underline')}
                    title="Tagiga chizish"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Underline className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('formatBlock', '<h2>')}
                    title="Katta sarlavha"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Heading2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('formatBlock', '<h3>')}
                    title="Kichik sarlavha"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Heading3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('insertUnorderedList')}
                    title="Belgili ro'yxat"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execFormatCommand('insertOrderedList')}
                    title="Raqamli ro'yxat"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ListOrdered className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {canEdit && (
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('edit')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    viewMode === 'edit'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Tahrirlash</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (docEditorRef.current) {
                      setDocHtml(sanitizeDocumentHtml(docEditorRef.current.innerHTML));
                    }
                    setViewMode('read');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    viewMode === 'read'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>O'qish rejimi</span>
                </button>
              </div>
            )}
          </div>
        )}

        {file.editorKind === 'text' && canEdit && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Belgilar soni: {plainText.length}
            </span>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                  viewMode === 'edit'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Tahrirlash</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('read')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
                  viewMode === 'read'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>O'qish rejimi</span>
              </button>
            </div>
          </div>
        )}

        {file.editorKind === 'spreadsheet' && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {sheets.map((s, idx) => (
                <button
                  key={`${s.name}-${idx}`}
                  type="button"
                  onClick={() => setActiveSheetIdx(idx)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    activeSheetIdx === idx
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {s.name}
                </button>
              ))}
              {canEdit && !file.name.toLowerCase().endsWith('.csv') && (
                <button
                  type="button"
                  onClick={() => {
                    setSheets((prev) => [
                      ...prev,
                      {
                        name: `Sahifa ${prev.length + 1}`,
                        rows: [
                          ['', '', '', ''],
                          ['', '', '', ''],
                        ],
                      },
                    ]);
                    setActiveSheetIdx(sheets.length);
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Sahifa</span>
                </button>
              )}
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={addSpreadsheetRow}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Qator</span>
                </button>
                <button
                  type="button"
                  onClick={addSpreadsheetColumn}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ustun</span>
                </button>
              </div>
            )}
          </div>
        )}

        {file.editorKind === 'image' && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
            {!annotateMode ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Kichiklashtirish"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-w-[48px] text-center">
                  {Math.round(imageZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Kattalashtirish"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawTool('pen')}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium ${
                    drawTool === 'pen'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Qalam</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawTool('rect')}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium ${
                    drawTool === 'rect'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Belgilash ramkasi</span>
                </button>
                <div className="flex items-center gap-1.5 pl-1">
                  {['#ef4444', '#2563eb', '#16a34a', '#eab308'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBrushColor(c)}
                      aria-label={`Rang ${c}`}
                      style={{ backgroundColor: c }}
                      className={`w-6 h-6 rounded-full border-2 ${
                        brushColor === c
                          ? 'border-slate-900 dark:border-white scale-110'
                          : 'border-transparent opacity-80'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadOriginalImageToCanvas}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Tozalash</span>
                </button>
              </div>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => setAnnotateMode((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  annotateMode
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{annotateMode ? "Ko'rishga qaytish" : 'Rasmga belgi chizish'}</span>
              </button>
            )}
          </div>
        )}

        {/* Main Workspace Body */}
        <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-6">
          {file.editorKind === 'document' && (
            <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-10 min-h-[60vh]">
              {canEdit && viewMode === 'edit' ? (
                <div
                  ref={docEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={(e) => setDocHtml(e.currentTarget.innerHTML)}
                  className="min-h-[52vh] outline-none text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:dark:border-slate-700 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:dark:border-slate-700 [&_th]:p-2 [&_th]:bg-slate-50 [&_th]:dark:bg-slate-800"
                />
              ) : (
                <div
                  dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(docHtml) }}
                  className="text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:dark:border-slate-700 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:dark:border-slate-700 [&_th]:p-2 [&_th]:bg-slate-50 [&_th]:dark:bg-slate-800"
                />
              )}
            </div>
          )}

          {file.editorKind === 'text' && (
            <div className="max-w-4xl mx-auto">
              {canEdit && viewMode === 'edit' ? (
                <textarea
                  value={plainText}
                  onChange={(e) => setPlainText(e.target.value)}
                  rows={22}
                  className="w-full min-h-[62vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 text-sm font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              ) : (
                <pre className="w-full min-h-[62vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 text-sm font-mono whitespace-pre-wrap break-words leading-relaxed text-slate-900 dark:text-slate-100">
                  {plainText || "Fayl matni bo'sh."}
                </pre>
              )}
            </div>
          )}

          {file.editorKind === 'spreadsheet' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              {sheetLoading ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Jadval ma'lumotlari yuklanmoqda...
                </div>
              ) : (
                <div className="overflow-auto max-h-[65vh]">
                  <table className="w-full border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                      <tr>
                        <th className="w-12 border border-slate-200 dark:border-slate-700 px-2 py-2 text-center font-mono text-xs text-slate-500 dark:text-slate-400">
                          #
                        </th>
                        {Array.from({ length: maxColCount }).map((_, cIdx) => (
                          <th
                            key={cIdx}
                            className="min-w-[140px] border border-slate-200 dark:border-slate-700 px-2 py-2 text-center font-mono text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {getColumnLetter(cIdx)}
                          </th>
                        ))}
                        {canEdit && (
                          <th className="w-10 border border-slate-200 dark:border-slate-700 px-2 py-2" />
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {currentSheet.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={
                            rIdx === 0
                              ? 'bg-slate-50 dark:bg-slate-800/60 font-semibold'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                          }
                        >
                          <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-mono tabular-nums text-xs text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-950">
                            {rIdx + 1}
                          </td>
                          {Array.from({ length: maxColCount }).map((_, cIdx) => {
                            const val = row[cIdx] ?? '';
                            return (
                              <td
                                key={cIdx}
                                className="border border-slate-200 dark:border-slate-800 p-0"
                              >
                                {canEdit ? (
                                  <input
                                    type="text"
                                    value={val}
                                    onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                                    className={`w-full min-h-[38px] px-2.5 py-1.5 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-blue-50/60 dark:focus:bg-blue-950/40 ${
                                      rIdx === 0 ? 'font-semibold' : ''
                                    }`}
                                  />
                                ) : (
                                  <div className="min-h-[38px] px-2.5 py-2 text-slate-900 dark:text-slate-100">
                                    {val}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                          {canEdit && (
                            <td className="border border-slate-200 dark:border-slate-800 px-1 text-center">
                              {currentSheet.rows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeSpreadsheetRow(rIdx)}
                                  title="Qatorni o'chirish"
                                  className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {file.editorKind === 'pdf' && (
            <div className="max-w-5xl mx-auto space-y-3 h-full flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Agar mobil brauzerda PDF ko‘rinmasa, «Yuklab olish» tugmasi orqali oching.
                </span>
                <button
                  type="button"
                  onClick={() => downloadTaskFile(file)}
                  className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF faylni yuklab olish</span>
                </button>
              </div>
              {pdfBlobUrl ? (
                <iframe
                  title={file.name}
                  src={pdfBlobUrl}
                  className="w-full flex-1 min-h-[62vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white"
                />
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                  PDF fayl ma'lumotlari mavjud emas.
                </div>
              )}
            </div>
          )}

          {file.editorKind === 'image' && (
            <div className="flex flex-col items-center justify-center min-h-[60vh]">
              {annotateMode ? (
                <div className="space-y-2 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Rasm ustiga kamchilik yoki izoh belgisini chizing va «Saqlash» tugmasini bosing.
                  </p>
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    className="max-w-full max-h-[64vh] rounded-xl border border-slate-300 dark:border-slate-700 bg-white shadow-md touch-none cursor-crosshair mx-auto"
                  />
                </div>
              ) : imageDataUrl ? (
                <div className="overflow-auto max-w-full max-h-[68vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
                  <img
                    src={imageDataUrl}
                    alt={file.name}
                    style={{ transform: `scale(${imageZoom})`, transformOrigin: 'top center' }}
                    className="max-h-[62vh] w-auto object-contain transition-transform"
                  />
                </div>
              ) : (
                <div className="text-sm text-slate-500">Rasm yuklanmadi.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
