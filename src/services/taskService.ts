import {
  Department,
  StaffMember,
  StaffRole,
  Task,
  TaskEvent,
  TaskPriority,
  TaskStatus,
} from '../types';
import { apiRequest, setAuthToken } from './apiClient';

export interface AuthStatusResponse {
  needsBootstrap: boolean;
  envPasscodeConfigured: boolean;
  telegramConfigured: boolean;
}

export interface AuthSessionResponse {
  token: string;
  user: StaffMember;
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status', { skipAuth: true });
}

export async function bootstrapSuperAdmin(payload: {
  displayName: string;
  username: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const resp = await apiRequest<AuthSessionResponse>('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: payload,
    skipAuth: true,
  });
  setAuthToken(resp.token);
  return resp;
}

export async function loginWithCredentials(
  username: string,
  password: string
): Promise<AuthSessionResponse> {
  const resp = await apiRequest<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: { username, password },
    skipAuth: true,
  });
  setAuthToken(resp.token);
  return resp;
}

export async function fetchCurrentUser(silent = false): Promise<{
  user: StaffMember;
  telegramConfigured: boolean;
}> {
  return apiRequest<{ user: StaffMember; telegramConfigured: boolean }>('/api/auth/me', {
    skipUnauthorizedHandler: silent,
  });
}

export async function logoutSession(): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    skipAuth: true,
    skipUnauthorizedHandler: true,
  });
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}

// --- Departments ---
export async function fetchDepartments(): Promise<Department[]> {
  const res = await apiRequest<{ departments?: Department[] }>('/api/departments');
  return Array.isArray(res?.departments) ? res.departments : [];
}

export async function createDepartment(input: {
  name: string;
  description: string;
  headMember: StaffMember | null;
}): Promise<Department> {
  const res = await apiRequest<{ department: Department }>('/api/departments', {
    method: 'POST',
    body: {
      name: input.name,
      description: input.description,
      headId: input.headMember?.uid ?? '',
    },
  });
  return res.department;
}

export async function updateDepartment(
  dept: Department,
  input: {
    name: string;
    description: string;
    headMember: StaffMember | null;
    active: boolean;
  }
): Promise<Department> {
  const res = await apiRequest<{ department: Department }>(
    `/api/departments/${encodeURIComponent(dept.id)}`,
    {
      method: 'PUT',
      body: {
        name: input.name,
        description: input.description,
        headId: input.headMember?.uid ?? '',
        active: input.active,
      },
    }
  );
  return res.department;
}

export async function deleteDepartment(deptId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/departments/${encodeURIComponent(deptId)}`, {
    method: 'DELETE',
  });
}

export async function assignStaffToDepartment(
  member: StaffMember,
  dept: Department | null
): Promise<StaffMember> {
  const res = await apiRequest<{ member: StaffMember }>(
    `/api/staff/${encodeURIComponent(member.uid)}`,
    {
      method: 'PUT',
      body: {
        displayName: member.displayName,
        departmentId: dept ? dept.id : '',
        department: dept ? dept.name : "Umumiy bo'lim",
      },
    }
  );
  return res.member;
}

// --- Staff Management ---
export async function fetchStaff(): Promise<StaffMember[]> {
  const res = await apiRequest<{ staff?: StaffMember[] }>('/api/staff');
  return Array.isArray(res?.staff) ? res.staff : [];
}

export async function createStaffMemberByAdmin(input: {
  displayName: string;
  username: string;
  password: string;
  phone: string;
  role: StaffRole;
  departmentId: string;
  department: string;
  position: string;
  active: boolean;
}): Promise<StaffMember> {
  const res = await apiRequest<{ member: StaffMember }>('/api/staff', {
    method: 'POST',
    body: input,
  });
  return res.member;
}

export async function updateStaffMemberByAdmin(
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
): Promise<StaffMember> {
  const res = await apiRequest<{ member: StaffMember }>(
    `/api/staff/${encodeURIComponent(targetUid)}`,
    {
      method: 'PUT',
      body: updates,
    }
  );
  return res.member;
}

export async function deleteStaffMemberByAdmin(member: StaffMember): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/staff/${encodeURIComponent(member.uid)}`, {
    method: 'DELETE',
  });
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName: string;
    department: string;
    position: string;
  }
): Promise<StaffMember> {
  const res = await apiRequest<{ member: StaffMember }>(
    `/api/staff/${encodeURIComponent(uid)}`,
    {
      method: 'PUT',
      body: updates,
    }
  );
  return res.member;
}

// --- Tasks & Events ---
export async function fetchTasks(): Promise<Task[]> {
  const res = await apiRequest<{ tasks?: Task[] }>('/api/tasks');
  return Array.isArray(res?.tasks) ? res.tasks : [];
}

export async function fetchTaskEvents(taskId: string): Promise<TaskEvent[]> {
  const res = await apiRequest<{ events?: TaskEvent[] }>(
    `/api/tasks/${encodeURIComponent(taskId)}/events`
  );
  return Array.isArray(res?.events) ? res.events : [];
}

export interface CreateTaskInput {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: Date;
  assignee: StaffMember;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const res = await apiRequest<{ task: Task }>('/api/tasks', {
    method: 'POST',
    body: {
      title: input.title,
      description: input.description,
      priority: input.priority,
      dueAt: input.dueDate.getTime(),
      assigneeId: input.assignee.uid,
    },
  });
  return res.task;
}

export async function updateTaskDetails(
  task: Task,
  updates: {
    title: string;
    description: string;
    priority: TaskPriority;
    dueDate: Date;
    assignee?: StaffMember;
    status?: TaskStatus;
  }
): Promise<Task> {
  const res = await apiRequest<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(task.id)}`,
    {
      method: 'PUT',
      body: {
        title: updates.title,
        description: updates.description,
        priority: updates.priority,
        dueAt: updates.dueDate.getTime(),
        assigneeId: updates.assignee?.uid,
        status: updates.status,
      },
    }
  );
  return res.task;
}

export async function acknowledgeTask(task: Task): Promise<Task> {
  const res = await apiRequest<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(task.id)}/acknowledge`,
    { method: 'POST' }
  );
  return res.task;
}

export async function submitTaskResult(
  task: Task,
  resultNote: string,
  resultLink: string
): Promise<Task> {
  const res = await apiRequest<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(task.id)}/submit`,
    {
      method: 'POST',
      body: { resultNote, resultLink },
    }
  );
  return res.task;
}

export async function approveTaskSubmission(
  task: Task,
  reviewNote: string
): Promise<Task> {
  const res = await apiRequest<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(task.id)}/approve`,
    {
      method: 'POST',
      body: { reviewNote },
    }
  );
  return res.task;
}

export async function rejectTaskSubmission(
  task: Task,
  reason: string
): Promise<Task> {
  const res = await apiRequest<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(task.id)}/reject`,
    {
      method: 'POST',
      body: { reason },
    }
  );
  return res.task;
}

export async function deleteTask(taskId: string): Promise<void> {
  await apiRequest<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
  });
}
