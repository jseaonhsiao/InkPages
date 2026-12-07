import type {
  AvatarPreset,
  CoverDesign,
  CraftScores,
  Genre,
  HighlightColor,
  LiteraryCritiqueDimensions,
  NoteType,
  RecommendationCategory,
  SourceFileMeta,
  WorkshopBootstrapData,
} from '../types';

// In-memory Bearer token (never written to localStorage); HttpOnly cookie maintains session across reloads
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'zhijian-client',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `请求失败（${res.status}）`);
  }
  return payload;
}

export const workshopApi = {
  bootstrap: () => request<WorkshopBootstrapData>('/api/bootstrap'),

  register: async (body: {
    email: string;
    password: string;
    penName: string;
    avatarPreset?: AvatarPreset;
    avatarUrl?: string;
    motto?: string;
    primaryGenres?: Genre[];
    city?: string;
  }) => {
    const setupToken = window.prompt('请输入管理员初始化密钥（ADMIN_SETUP_TOKEN）');
    if (!setupToken?.trim()) {
      throw new Error('请输入管理员初始化密钥。');
    }

    const res = await request<{ token: string; data: WorkshopBootstrapData }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'X-Admin-Setup-Token': setupToken.trim() },
      }
    );
    setMemoryToken(res.token);
    return res.data;
  },

  login: async (body: { email: string; password: string }) => {
    const res = await request<{ token: string; data: WorkshopBootstrapData }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(body) }
    );
    setMemoryToken(res.token);
    return res.data;
  },

  logout: async () => {
    const res = await request<{ data: WorkshopBootstrapData }>('/api/auth/logout', {
      method: 'POST',
    });
    setMemoryToken(null);
    return res.data;
  },

  updateProfile: (body: {
    penName?: string;
    avatarPreset?: AvatarPreset;
    avatarUrl?: string | null;
    motto?: string;
    bio?: string;
