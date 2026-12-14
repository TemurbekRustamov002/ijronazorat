import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import mammoth from 'mammoth';
import { BLUEPRINT_LIMITS, FileEditorKind, TaskFile } from '../types';
import { apiDownloadFile } from '../services/apiClient';

export interface SpreadsheetSheetData {
  name: string;
  rows: string[][];
}

export interface PreparedFilePayload {
  name: string;
  mimeType: string;
  editorKind: FileEditorKind;
  textContent: string;
  dataBase64: string;
  sizeBytes: number;
}

export function detectEditorKind(fileName: string, mimeType: string): FileEditorKind {
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mimeType.includes('spreadsheet') ||
    mimeType === 'text/csv'
  ) {
    return 'spreadsheet';
  }
  if (
    lower.endsWith('.docx') ||
    lower.endsWith('.doc') ||
    lower.endsWith('.rtf') ||
    mimeType.includes('wordprocessingml') ||
    mimeType === 'application/msword'
  ) {
    return 'document';
  }
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return 'pdf';
  }
  if (
    /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(lower) ||
    mimeType.startsWith('image/')
  ) {
    return 'image';
  }
  return 'text';
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRemainingTtl(expiresAt?: number, nowMs = Date.now()): string {
  if (!expiresAt) return '5 kun saqlanadi';
  const diffMs = expiresAt - nowMs;
  if (diffMs <= 0) return 'Muddati tugagan';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return hours > 0 ? `${days} kun ${hours} soat qoldi` : `${days} kun qoldi`;
  }
  if (totalHours >= 1) return `${totalHours} soat qoldi`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `${mins} daqiqa qoldi`;
}

export function validateUploadFileSize(file: File): void {
  if (file.size > BLUEPRINT_LIMITS.MAX_UPLOAD_BYTES) {
    throw new Error(
      `"${file.name}" hajmi juda katta (${formatBytes(file.size)}). Maksimal ruxsat etilgan hajm: 20 MB.`
    );
  }
}

export async function prepareUploadedFile(file: File): Promise<PreparedFilePayload> {
  validateUploadFileSize(file);

  const name = file.name.trim().slice(0, BLUEPRINT_LIMITS.FILE_NAME_MAX) || 'hujjat.txt';
  const mimeType =
    (file.type || 'application/octet-stream').slice(0, BLUEPRINT_LIMITS.FILE_MIME_MAX);
  const editorKind = detectEditorKind(name, mimeType);
  const lower = name.toLowerCase();

  if (editorKind === 'text' || lower.endsWith('.csv')) {
    const text = await file.text();
    if (text.length > BLUEPRINT_LIMITS.FILE_TEXT_MAX) {
      throw new Error('Matn hajmi ruxsat etilgan chegaradan oshib ketdi.');
    }
    return {
      name,
      mimeType: lower.endsWith('.csv') ? 'text/csv' : mimeType || 'text/plain',
      editorKind,
      textContent: text,
      dataBase64: '',
      sizeBytes: file.size,
    };
  }

  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);

  let extractedHtml = '';
  if (editorKind === 'document' && lower.endsWith('.docx')) {
    try {
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
      extractedHtml = sanitizeDocumentHtml(result.value || '').slice(
        0,
        BLUEPRINT_LIMITS.FILE_TEXT_MAX
      );
    } catch {
      extractedHtml = '';
    }
  } else if (editorKind === 'document' && lower.endsWith('.doc')) {
    try {
      const rawText = await file.text();
      if (rawText.includes('<html') || rawText.includes('<body')) {
        extractedHtml = sanitizeDocumentHtml(rawText).slice(0, BLUEPRINT_LIMITS.FILE_TEXT_MAX);
      }
    } catch {
      extractedHtml = '';
    }
  }

  return {
    name,
    mimeType,
    editorKind,
    textContent: extractedHtml,
    dataBase64: base64,
    sizeBytes: file.size,
  };
}

export function sanitizeDocumentHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '');
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const blockedTags = ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base'];
  blockedTags.forEach((tag) => {
    parsed.querySelectorAll(tag).forEach((el) => el.remove());
  });

  const all = parsed.body.querySelectorAll('*');
  all.forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (
        name.startsWith('on') ||
        ((name === 'href' || name === 'src' || name === 'xlink:href') &&
          (val.startsWith('javascript:') || val.startsWith('data:text/html')))
      ) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return parsed.body.innerHTML;
}

function parseCsvRows(csvText: string): string[][] {
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  return lines.map((line) => {
    const row: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        row.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    row.push(current);
    return row;
  });
}

export async function parseSpreadsheetFromTaskFile(
  file: TaskFile
): Promise<SpreadsheetSheetData[]> {
  if (file.name.toLowerCase().endsWith('.csv') || (!file.dataBase64 && file.textContent)) {
    const rows = parseCsvRows(file.textContent || '');
    const normalized = rows.length > 0 ? rows : [['', '', '']];
    return [{ name: 'Jadval', rows: normalized }];
  }

  if (!file.dataBase64) {
    return [{ name: 'Jadval', rows: [['', '', ''], ['', '', '']] }];
  }

  const workbook = new ExcelJS.Workbook();
  const bytes = base64ToUint8Array(file.dataBase64);
  await workbook.xlsx.load(bytes.buffer as ArrayBuffer);

  const sheets: SpreadsheetSheetData[] = [];
  workbook.eachSheet((ws) => {
    const rows: string[][] = [];
    const maxCols = Math.max(ws.columnCount || 1, 5);
    ws.eachRow({ includeEmpty: true }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= maxCols; c++) {
        const val = row.getCell(c).value;
        if (val === null || val === undefined) {
          cells.push('');
        } else if (typeof val === 'object' && 'text' in val) {
          cells.push(String((val as { text: unknown }).text ?? ''));
        } else if (typeof val === 'object' && 'result' in val) {
          cells.push(String((val as { result: unknown }).result ?? ''));
        } else {
          cells.push(String(val));
        }
      }
      rows.push(cells);
    });
    if (rows.length === 0) {
      rows.push(['', '', '', '', '']);
    }
    sheets.push({ name: ws.name || 'Sahifa', rows });
  });

  return sheets.length > 0 ? sheets : [{ name: 'Sahifa 1', rows: [['', '', '']] }];
}

export async function serializeSpreadsheetToBase64(
  sheets: SpreadsheetSheetData[]
): Promise<{ base64: string; sizeBytes: number }> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IjroNazorat';
  workbook.modified = new Date();

  sheets.forEach((s, sIdx) => {
    const ws = workbook.addWorksheet(s.name || `Sahifa ${sIdx + 1}`);
    s.rows.forEach((r, rIdx) => {
      const excelRow = ws.addRow(r);
      if (rIdx === 0) {
        excelRow.font = { bold: true };
      }
    });
    const colCount = Math.max(...s.rows.map((r) => r.length), 1);
    for (let c = 1; c <= colCount; c++) {
      ws.getColumn(c).width = 20;
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer as ArrayBuffer);
  return { base64, sizeBytes: (buffer as ArrayBuffer).byteLength };
}

export function serializeSpreadsheetToCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          const str = String(cell ?? '');
          return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(',')
    )
    .join('\r\n');
}

export function buildWordCompatibleHtml(title: string, htmlBody: string): string {
  return `<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="uz">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #0f172a; margin: 24px; }
  h1, h2, h3 { color: #0f172a; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #cbd5e1; padding: 6px 8px; }
</style>
</head>
<body>
${htmlBody}
</body>
</html>`;
}

export async function downloadTaskFile(taskFile: TaskFile): Promise<void> {
  if (taskFile.id) {
    await apiDownloadFile(taskFile.id, taskFile.name);
    return;
  }

  let blob: Blob;
  let filename = taskFile.name;

  if (taskFile.editorKind === 'document' && taskFile.textContent) {
    if (taskFile.version === 1 && taskFile.dataBase64) {
      const bytes = base64ToUint8Array(taskFile.dataBase64);
      blob = new Blob([bytes.buffer as ArrayBuffer], { type: taskFile.mimeType });
    } else {
      const docHtml = buildWordCompatibleHtml(taskFile.name, taskFile.textContent);
      blob = new Blob(['\uFEFF', docHtml], { type: 'application/msword;charset=utf-8' });
      if (filename.toLowerCase().endsWith('.docx')) {
        filename = filename.slice(0, -5) + '.doc';
      }
    }
  } else if (taskFile.dataBase64) {
    const bytes = base64ToUint8Array(taskFile.dataBase64);
    blob = new Blob([bytes.buffer as ArrayBuffer], { type: taskFile.mimeType });
  } else {
    blob = new Blob([taskFile.textContent || ''], {
      type: taskFile.mimeType || 'text/plain;charset=utf-8',
    });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportDocumentContentToPdf(fileName: string, plainOrHtmlText: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = sanitizeDocumentHtml(plainOrHtmlText);
  const plainText = (tempDiv.innerText || tempDiv.textContent || plainOrHtmlText)
    .replace(/[\u2018\u2019\u02BB\u02BC`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, '-');

  const safeTitle = fileName.replace(/[\u2018\u2019\u02BB\u02BC`]/g, "'");
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(safeTitle, 15, 18);

  doc.setDrawColor(203, 213, 225);
  doc.line(15, 22, 195, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const lines = doc.splitTextToSize(plainText, 180);
  let y = 30;
  for (const line of lines) {
    if (y > 280) {
      doc.addPage();
      y = 20;
    }
    doc.text(line, 15, y);
    y += 5.5;
  }

  const baseName = fileName.replace(/\.[^.]+$/, '');
  doc.save(`${baseName}.pdf`);
}
