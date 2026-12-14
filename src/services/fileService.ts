import {
  FileCategory,
  FileEditorKind,
  TaskFile,
} from '../types';
import { serializeSpreadsheetToBase64 } from '../utils/fileCodec';
import { apiRequest, apiUploadFile } from './apiClient';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function fetchTaskFiles(taskId: string): Promise<TaskFile[]> {
  const res = await apiRequest<{ files?: TaskFile[] }>(
    `/api/tasks/${encodeURIComponent(taskId)}/files`
  );
  return Array.isArray(res?.files) ? res.files : [];
}

export async function uploadTaskFile(
  taskId: string,
  category: FileCategory,
  file: File
): Promise<TaskFile> {
  const res = await apiUploadFile<{ file: TaskFile }>(taskId, file, category);
  return res.file;
}

export async function createBlankTaskFile(
  taskId: string,
  category: FileCategory,
  kind: 'document' | 'spreadsheet' | 'text',
  rawTitle: string
): Promise<TaskFile> {
  const baseTitle = clampString(rawTitle, 140) || 'Yangi_hujjat';
  const cleanBase = baseTitle.replace(/\.(docx|doc|xlsx|csv|txt|md)$/i, '');

  let payload: {
    name: string;
    mimeType: string;
    category: FileCategory;
    textContent: string;
    dataBase64: string;
  };

  if (kind === 'document') {
    const html = `<h2>${cleanBase}</h2><p>Bu yerga hujjat matnini kiriting...</p>`;
    payload = {
      name: `${cleanBase}.doc`,
      mimeType: 'application/msword',
      category,
      textContent: html,
      dataBase64: '',
    };
  } else if (kind === 'spreadsheet') {
    const initialRows = [
      ['№', 'Ko‘rsatkich / Band', 'Qiymat / Natija', 'Izoh'],
      ['1', '', '', ''],
      ['2', '', '', ''],
      ['3', '', '', ''],
    ];
    const { base64 } = await serializeSpreadsheetToBase64([
      { name: 'Jadval', rows: initialRows },
    ]);
    payload = {
      name: `${cleanBase}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      category,
      textContent: '',
      dataBase64: base64,
    };
  } else {
    const txt = `# ${cleanBase}\n\nNatija yoki izoh matnini bu yerga yozing.\n`;
    payload = {
      name: `${cleanBase}.txt`,
      mimeType: 'text/plain',
      category,
      textContent: txt,
      dataBase64: '',
    };
  }

  const res = await apiRequest<{ file: TaskFile }>(
    `/api/tasks/${encodeURIComponent(taskId)}/files/blank`,
    {
      method: 'POST',
      body: payload,
    }
  );
  return res.file;
}

export async function fetchTaskFileContent(fileId: string): Promise<TaskFile> {
  const res = await apiRequest<{ file: TaskFile }>(
    `/api/files/${encodeURIComponent(fileId)}/content`
  );
  return res.file;
}

export async function saveEditedTaskFile(
  file: TaskFile,
  updates: {
    name?: string;
    mimeType?: string;
    editorKind?: FileEditorKind;
    textContent: string;
    dataBase64: string;
    sizeBytes: number;
  }
): Promise<TaskFile> {
  const res = await apiRequest<{ file: TaskFile }>(
    `/api/files/${encodeURIComponent(file.id)}`,
    {
      method: 'PUT',
      body: {
        name: updates.name || file.name,
        mimeType: updates.mimeType || file.mimeType,
        editorKind: updates.editorKind || file.editorKind,
        textContent: updates.textContent,
        dataBase64: updates.dataBase64,
      },
    }
  );
  return res.file;
}

export async function deleteTaskFile(fileId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });
}
