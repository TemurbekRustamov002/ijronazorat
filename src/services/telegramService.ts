import { TelegramProfileSummary, TelegramSettings, TelegramStatusResponse } from '../types';
import { apiRequest } from './apiClient';

export async function fetchTelegramStatus(): Promise<TelegramStatusResponse> {
  return apiRequest<TelegramStatusResponse>('/api/telegram/status');
}

export async function updateTelegramSettings(
  updates: Partial<TelegramSettings>
): Promise<TelegramStatusResponse> {
  return apiRequest<TelegramStatusResponse>('/api/telegram/settings', {
    method: 'PUT',
    body: updates,
  });
}

export async function createTelegramProfile(input: {
  label: string;
  botToken: string;
  channelId: string;
  activate?: boolean;
}): Promise<{ profile: TelegramProfileSummary; status: TelegramStatusResponse }> {
  return apiRequest<{ profile: TelegramProfileSummary; status: TelegramStatusResponse }>(
    '/api/telegram/profiles',
    {
      method: 'POST',
      body: input,
    }
  );
}

export async function updateTelegramProfile(
  profileId: string,
  input: {
    label: string;
    botToken?: string;
    channelId: string;
    activate?: boolean;
  }
): Promise<{ profile: TelegramProfileSummary; status: TelegramStatusResponse }> {
  return apiRequest<{ profile: TelegramProfileSummary; status: TelegramStatusResponse }>(
    `/api/telegram/profiles/${encodeURIComponent(profileId)}`,
    {
      method: 'PUT',
      body: input,
    }
  );
}

export async function activateTelegramProfile(
  profileId: string
): Promise<TelegramStatusResponse> {
  return apiRequest<TelegramStatusResponse>(
    `/api/telegram/profiles/${encodeURIComponent(profileId)}/activate`,
    {
      method: 'POST',
    }
  );
}

export async function checkTelegramProfile(
  profileId: string
): Promise<{ status: TelegramStatusResponse }> {
  return apiRequest<{ status: TelegramStatusResponse }>(
    `/api/telegram/profiles/${encodeURIComponent(profileId)}/check`,
    {
      method: 'POST',
    }
  );
}

export async function deleteTelegramProfile(
  profileId: string
): Promise<TelegramStatusResponse> {
  return apiRequest<TelegramStatusResponse>(
    `/api/telegram/profiles/${encodeURIComponent(profileId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function sendTelegramTestMessage(
  profileId?: string
): Promise<{ ok: boolean; messageId?: number; status: TelegramStatusResponse }> {
  return apiRequest<{ ok: boolean; messageId?: number; status: TelegramStatusResponse }>(
    '/api/telegram/test',
    {
      method: 'POST',
      body: profileId ? { profileId } : {},
    }
  );
}

export async function syncPendingTelegramFiles(): Promise<{
  attempted: number;
  synced: number;
  failed: number;
  status: TelegramStatusResponse;
}> {
  return apiRequest<{
    attempted: number;
    synced: number;
    failed: number;
    status: TelegramStatusResponse;
  }>('/api/telegram/sync-pending', {
    method: 'POST',
  });
}

export async function clearTelegramLogs(): Promise<TelegramStatusResponse> {
  return apiRequest<TelegramStatusResponse>('/api/telegram/logs', {
    method: 'DELETE',
  });
}
