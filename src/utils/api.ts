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
    const setupToken = window.prompt(
      '请输入管理员初始化密钥（ADMIN_SETUP_TOKEN）'
    );

    if (!setupToken || !setupToken.trim()) {
      throw new Error('请输入管理员初始化密钥。');
    }

    const res = await request<{
      token: string;
      data: WorkshopBootstrapData;
    }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: {
          'X-Admin-Setup-Token': setupToken.trim()
        }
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
    primaryGenres?: Genre[];
    city?: string;
  }) =>
    request<{ data: WorkshopBootstrapData }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  seedStarter: () =>
    request<{ data: WorkshopBootstrapData }>('/api/seed-starter', {
      method: 'POST',
    }).then((r) => r.data),

  analyzeWork: (paragraphs: string[], title?: string) =>
    request<{
      title: string;
      genre: Genre;
      subtitle?: string;
      tags: string[];
      usedAi: boolean;
    }>('/api/ai/analyze-work', {
      method: 'POST',
      body: JSON.stringify({ paragraphs, title }),
    }),

  suggestTags: (title: string, paragraphs: string[], commentText?: string) =>
    request<{ tags: string[]; usedAi: boolean }>('/api/ai/suggest-tags', {
      method: 'POST',
      body: JSON.stringify({ title, paragraphs, commentText }),
    }),

  submitWork: (body: {
    roundId?: string;
    title?: string;
    subtitle?: string;
    genre?: Genre;
    authorNote?: string;
    sourceFile?: SourceFileMeta;
    paragraphs: string[];
    tags?: string[];
    autoCover?: boolean;
  }) =>
    request<{ workId: string; usedAiCover: boolean; data:  }>('/api/works', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateWork: (
    workId: string,
    body: {
      title?: string;
      subtitle?: string;
      genre?: Genre;
      authorNote?: string;
      paragraphs?: string[];
      tags?: string[];
      clearCoverToTitleOnly?: boolean;
    }
  ) =>
    request<{ data: WorkshopBootstrapData }>(`/api/works/${encodeURIComponent(workId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  regenerateCover: (workId: string) =>
    request<{ usedAi: boolean; coverDesign: CoverDesign; data: WorkshopBootstrapData }>(
      `/api/works/${encodeURIComponent(workId)}/regenerate-cover`,
      { method: 'POST' }
    ),

  toggleWorkLike: (workId: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/works/${encodeURIComponent(workId)}/like`,
      { method: 'POST' }
    ).then((r) => r.data),

  toggleParagraphLike: (workId: string, paragraphIndex: number) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/works/${encodeURIComponent(workId)}/paragraph-like`,
      { method: 'POST', body: JSON.stringify({ paragraphIndex }) }
    ).then((r) => r.data),

  addHighlight: (body: {
    workId: string;
    paragraphIndex: number;
    startOffset: number;
    endOffset: number;
    selectedText: string;
    color: HighlightColor;
    noteType?: NoteType;
    note?: string;
  }) =>
    request<{ data: WorkshopBootstrapData }>('/api/highlights', {
      method: 'POST',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  deleteHighlight: (highlightId: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/highlights/${encodeURIComponent(highlightId)}`,
      { method: 'DELETE' }
    ).then((r) => r.data),

  toggleHighlightLike: (highlightId: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/highlights/${encodeURIComponent(highlightId)}/like`,
      { method: 'POST' }
    ).then((r) => r.data),

  addHighlightReply: (highlightId: string, content: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/highlights/${encodeURIComponent(highlightId)}/replies`,
      { method: 'POST', body: JSON.stringify({ content }) }
    ).then((r) => r.data),

  addPeerReview: (body: {
    workId: string;
    overallComment: string;
    interviewQuestion?: string;
    dimensions?: LiteraryCritiqueDimensions;
    scores?: CraftScores | null;
    endorsedTags: string[];
  }) =>
    request<{ data: WorkshopBootstrapData }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  addReviewReply: (reviewId: string, content: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/reviews/${encodeURIComponent(reviewId)}/replies`,
      { method: 'POST', body: JSON.stringify({ content }) }
    ).then((r) => r.data),

  addRecommendation: (body: {
    category: RecommendationCategory;
    title: string;
    creator?: string;
    reason: string;
    workId?: string;
  }) =>
    request<{ data: WorkshopBootstrapData }>('/api/recommendations', {
      method: 'POST',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  deleteRecommendation: (id: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/recommendations/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ).then((r) => r.data),

  toggleRecommendationLike: (id: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/recommendations/${encodeURIComponent(id)}/like`,
      { method: 'POST' }
    ).then((r) => r.data),

  createRound: (body: { title?: string; themePrompt?: string; deadline: string }) =>
    request<{ data: WorkshopBootstrapData }>('/api/rounds', {
      method: 'POST',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  toggleRoundReveal: (roundId: string) =>
    request<{ data: WorkshopBootstrapData }>(
      `/api/rounds/${encodeURIComponent(roundId)}/toggle-reveal`,
      { method: 'POST' }
    ).then((r) => r.data),
};
