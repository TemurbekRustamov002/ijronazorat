import { FileCategory } from '../types';

// Auth token is kept strictly in JS memory — never stored in localStorage/sessionStorage.
let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function clearAuthToken(): void {
  memoryToken = null;
}

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
    skipUnauthorizedHandler?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'IjroNazorat',
  };
  if (!options.skipAuth && memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  let parsedOk = false;
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
        parsedOk = true;
      }
    } catch {
      parsedOk = false;
    }
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      !options.skipAuth &&
      !options.skipUnauthorizedHandler &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Server xatosi (${res.status})`;
    throw new Error(msg);
  }

  if (!parsedOk) {
    throw new Error("Serverdan noto'g'ri formatda javob qaytdi. Sahifani yangilang.");
  }

  return data as T;
}

export async function apiUploadFile<T>(
  taskId: string,
  file: File,
  category: FileCategory
): Promise<T> {
  const formData = new FormData();
  formData.append('category', category);
  formData.append('file', file);

  const headers: Record<string, string> = {
    'X-Requested-With': 'IjroNazorat',
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/files`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  });

  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  let parsedOk = false;
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
        parsedOk = true;
      }
    } catch {
      parsedOk = false;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Faylni yuklashda xatolik (${res.status})`;
    throw new Error(msg);
  }

  if (!parsedOk) {
    throw new Error("Fayl yuklash javobi noto'g'ri formatda qaytdi.");
  }

  return data as T;
}

export async function apiDownloadFile(fileId: string, fileName: string): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'IjroNazorat',
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/download`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    let msg = `Faylni yuklab olishda xatolik (${res.status})`;
    try {
      const data = (await res.json()) as Record<string, unknown>;
      if (typeof data.error === 'string' && data.error) {
        msg = data.error;
      }
    } catch {
      // Non-JSON error response
    }
    throw new Error(msg);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
