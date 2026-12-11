import {
  ALL_GENRES,
  ALL_RECOMMENDATION_CATEGORIES,
  DEFAULT_QUALITY_TAGS,
} from '../src/types.ts';
import type {
  AnnotationReply,
  AvatarPreset,
  CoverDesign,
  CoverMotif,
  CraftScores,
  CritiqueRound,
  Genre,
  Highlight,
  HighlightColor,
  LiteraryCritiqueDimensions,
  LiteraryWork,
  Member,
  NoteType,
  PeerReview,
  RecommendationCategory,
  ReviewReply,
  SourceFileMeta,
  WorkRecommendation,
  WorkshopBootstrapData,
} from '../src/types.ts';
import {
  STARTER_RECOMMENDATIONS,
  STARTER_REVIEWS,
  STARTER_ROUNDS,
  STARTER_WORKS,
} from '../src/utils/seedData.ts';
import { ensureSchema } from './sql.ts';
import type { SqlExecutor } from './sql.ts';

export interface HandlerRuntimeEnv {
  db: SqlExecutor;
  sessionSecret: string;
  geminiApiKey?: string;
  adminSetupToken?: string;
  registrationInviteCode?: string;
  isHttps?: boolean;
}

const COOKIE_NAME = 'inkpages_session';
const HEAVENLY_STEMS = [
  '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸',
  '子', '丑', '寅', '卯', '辰', '巳',
];
const VALID_AVATAR_PRESETS = new Set<AvatarPreset>([
  'ink-green',
  'charcoal',
  'amber',
  'slate',
  'rose',
  'indigo',
]);
const VALID_MOTIFS: CoverMotif[] = [
  'rain',
  'waves',
  'hills',
  'lines',
  'moon',
  'arch',
  'leaf',
  'none',
];
const SAFE_HEX = /^#[0-9a-fA-F]{6}$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// ---------- Crypto Helpers (Web Crypto API — works identically on Cloudflare Workers & Node 22) ----------

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    256
  );
  return `pbkdf2_v1$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2_v1') return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || saltHex.length !== 32 || hashHex.length !== 64) return false;
  const salt = hexToBytes(saltHex);
  const expected = hexToBytes(hashHex);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    256
  );
  return timingSafeEqual(new Uint8Array(bits), expected);
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return new Uint8Array(sig);
}

async function signSessionToken(memberId: string, secret: string): Promise<string> {
  const payload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify({ sub: memberId, iat: Date.now() }))
  );
  const sig = bytesToBase64Url(await hmacSha256(secret, payload));
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string, secret: string): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const expected = await hmacSha256(secret, payload);
    const actual = base64UrlToBytes(sig);
    if (!timingSafeEqual(actual, expected)) return null;
    const data = JSON.parse(textDecoder.decode(base64UrlToBytes(payload))) as {
      sub?: string;
      iat?: number;
    };
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
    if (
      typeof data.sub !== 'string' ||
      typeof data.iat !== 'number' ||
      Date.now() - data.iat > maxAgeMs
    ) {
      return null;
    }
    return data.sub;
  } catch {
    return null;
  }
}

// ---------- Formatting & Sanitization Helpers ----------

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function formatTodayDate(daysAhead = 0): string {
  const now = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatNowTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 220_000
  ) {
    return trimmed;
  }
  return null;
}

function sanitizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 12);
    if (clean.length >= 1 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    if (out.length >= 8) break;
  }
  return out;
}

function sanitizeGenres(raw: unknown, fallbackSingle?: unknown): Genre[] {
  const out: Genre[] = [];
  if (Array.isArray(raw)) {
    for (const g of raw) {
      if (ALL_GENRES.includes(g as Genre) && !out.includes(g as Genre)) {
        out.push(g as Genre);
      }
    }
  }
  if (out.length === 0 && ALL_GENRES.includes(fallbackSingle as Genre)) {
    out.push(fallbackSingle as Genre);
  }
  if (out.length === 0) out.push('短篇小说');
  return out.slice(0, 5);
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

function buildSessionCookie(token: string, isHttps: boolean): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  return parts.join('; ');
}

function buildClearCookie(isHttps: boolean): string {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
    'Max-Age=0',
  ];
  return parts.join('; ');
}

// ---------- AI Analysis & Cover Helpers (Web-Standard Fetch) ----------

function isGeminiConfigured(apiKey?: string): boolean {
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function buildTitleOnlyCover(): CoverDesign {
  return {
    mode: 'title-only',
    paletteBg: '#F1EEE7',
    paletteAccent: '#1E4D3B',
    paletteInk: '#1A1917',
    motif: 'none',
  };
}

function heuristicAnalyzeWork(paragraphs: string[], rawTitle?: string): {
  title: string;
  genre: Genre;
  subtitle?: string;
  tags: string[];
  usedAi: boolean;
} {
  const joined = paragraphs.join('\n\n');
  const firstPara = (paragraphs[0] ?? '').trim();

  let title = (rawTitle ?? '').trim();
  if (!title) {
    const firstLine = firstPara.split('\n')[0]?.trim() ?? '';
    if (firstLine.length > 0 && firstLine.length <= 24 && !/[。！？，；]/.test(firstLine)) {
      title = firstLine.replace(/^[#《「【\s]+|[》」】\s]+$/g, '');
    } else {
      const sentence = firstPara.split(/[。！？\n]/)[0]?.trim() ?? '无题手稿';
      title = sentence.slice(0, 14) + (sentence.length > 14 ? '…' : '');
    }
  }

  let genre: Genre = '散文随笔';
  if (/【时间】|【地点】|【人物】|（.*）.*：/.test(joined)) {
    genre = '剧本片段';
  } else if (
    paragraphs.some((p) => p.includes('\n')) &&
    paragraphs.every((p) => p.split('\n').every((line) => line.length <= 38))
  ) {
    genre = '现代诗';
  } else if (/[“"「].*[”"」]/.test(joined) && joined.length > 180) {
    genre = '短篇小说';
  } else if (/采访|走访|师傅|记者|一九|年代|工厂|老屋/.test(joined)) {
    genre = '非虚构';
  }

  const tags: string[] = [];
  if (genre === '现代诗') tags.push('诗性留白', '意象克制');
  else if (genre === '剧本片段') tags.push('结构实验', '人物立体');
  else if (genre === '非虚构') tags.push('非虚构现场', '细节白描');
  else if (genre === '短篇小说') tags.push('叙事张力', '结尾余韵');
  else tags.push('细节白描', '语言质感');

  return { title: title || '无题手稿', genre, tags, usedAi: false };
}

async function callGeminiJson<T>(
  apiKey: string | undefined,
  prompt: string,
  systemInstruction?: string
): Promise<T | null> {
  if (!isGeminiConfigured(apiKey)) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey!)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemInstruction
          ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
          : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    return JSON.parse(text.trim()) as T;
  } catch {
    return null;
  }
}

async function analyzeWork(
  apiKey: string | undefined,
  paragraphs: string[],
  rawTitle?: string
): Promise<{
  title: string;
  genre: Genre;
  subtitle?: string;
  tags: string[];
  usedAi: boolean;
}> {
  const fallback = heuristicAnalyzeWork(paragraphs, rawTitle);
  const parsed = await callGeminiJson<
    Partial<{ title: string; genre: string; subtitle: string; tags: string[] }>
  >(
    apiKey,
    `请分析下面这篇中文写作小组投稿，返回 JSON（含 title, genre, subtitle, tags 数组）。\n已有参考标题：${rawTitle || '（未填写）'}\n\n正文节选：\n${paragraphs.join('\n\n').slice(0, 3000)}`,
    `你是资深华语文学期刊编辑。genre 必须严格从以下五项选一：${ALL_GENRES.join('、')}。tags 为 2-3 个4字以内中文文学标签（参考：${DEFAULT_QUALITY_TAGS.join('、')}）。`
  );
  if (!parsed) return fallback;

  const validGenre = ALL_GENRES.includes(parsed.genre as Genre)
    ? (parsed.genre as Genre)
    : fallback.genre;
  const cleanTags = (parsed.tags ?? [])
    .map((t) => String(t).trim())
    .filter((t) => t.length >= 2 && t.length <= 10)
    .slice(0, 4);

  return {
    title: rawTitle?.trim() || parsed.title?.trim() || fallback.title,
    genre: validGenre,
    subtitle: parsed.subtitle?.trim() || undefined,
    tags: cleanTags.length > 0 ? cleanTags : fallback.tags,
    usedAi: true,
  };
}

async function generateEditorialCover(
  apiKey: string | undefined,
  title: string,
  genre: Genre,
  paragraphs: string[]
): Promise<{ coverDesign: CoverDesign; usedAi: boolean }> {
  const parsed = await callGeminiJson<
    Partial<{ paletteBg: string; paletteAccent: string; motif: string; epigraph: string }>
  >(
    apiKey,
    `请为以下文学作品设计一套极简书刊封面视觉方案（JSON：paletteBg, paletteAccent, motif, epigraph）。\n标题：${title}\n体裁：${genre}\n正文节选：\n${paragraphs.join('\n').slice(0, 2200)}`,
    `你是极简主义书籍装帧设计师。paletteBg 为低饱和度浅纸色十六进制（如 #ECE9E1），paletteAccent 为沉静深色印章十六进制（如 #1E4D3B），motif 只能从 ${VALID_MOTIFS.join(', ')} 选一，epigraph 为不超过 26 字的书封题记。`
  );
  if (!parsed) return { coverDesign: buildTitleOnlyCover(), usedAi: false };

  const getLuminance = (hex: string): number => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const rawBg = SAFE_HEX.test(parsed.paletteBg ?? '') ? parsed.paletteBg! : '#ECE9E1';
  const paletteBg = getLuminance(rawBg) >= 0.78 ? rawBg : '#ECE9E1';
  const rawAccent = SAFE_HEX.test(parsed.paletteAccent ?? '') ? parsed.paletteAccent! : '#1E4D3B';
  const paletteAccent = getLuminance(rawAccent) <= 0.55 ? rawAccent : '#1E4D3B';
  const motif = VALID_MOTIFS.includes(parsed.motif as CoverMotif)
    ? (parsed.motif as CoverMotif)
    : 'lines';

  return {
    coverDesign: {
      mode: 'ai-plate',
      paletteBg,
      paletteAccent,
      paletteInk: '#1A1917',
      motif,
      epigraph: parsed.epigraph?.trim().slice(0, 36) || undefined,
    },
    usedAi: true,
  };
}

async function suggestCraftTags(
  apiKey: string | undefined,
  title: string,
  paragraphs: string[],
  commentText?: string
): Promise<{ tags: string[]; usedAi: boolean }> {
  const fallback = heuristicAnalyzeWork(paragraphs, title);
  const parsed = await callGeminiJson<{ tags?: string[] }>(
    apiKey,
    `请根据作品与评议内容，返回 JSON {"tags": ["...", "...", "..."]}，包含 3 个精炼中文文学特质标签（每个 2-6 字）。\n标题：${title}\n正文：${paragraphs.join('\n').slice(0, 2200)}\n评议内容：${commentText || '（暂无）'}`
  );
  const clean = (parsed?.tags ?? [])
    .map((t) => String(t).trim())
    .filter((t) => t.length >= 2 && t.length <= 10)
    .slice(0, 4);
  if (clean.length > 0) return { tags: clean, usedAi: true };
  return { tags: fallback.tags, usedAi: false };
}

// ---------- Database Row Interfaces & Bootstrap Projection ----------

interface MemberRow {
  id: string;
  email: string;
  password_hash: string;
  pen_name: string;
  avatar_preset: string;
  avatar_url: string | null;
  role: string;
  city: string;
  motto: string;
  bio: string;
  primary_genre: string;
  primary_genres_json: string;
  joined_date: string;
}

interface RoundRow {
  id: string;
  issue_number: number;
  title: string;
  theme_prompt: string;
  status: string;
  start_date: string;
  deadline: string;
  revealed_at: string | null;
  required_reviews_per_work: number;
  hero_image: string;
  creator_id: string;
}

interface WorkRow {
  id: string;
  round_id: string;
  anonymous_code: string;
  title: string;
  subtitle: string | null;
  genre: string;
  author_id: string;
  submitted_at: string;
  updated_at: string | null;
  cover_image: string | null;
  cover_caption: string | null;
  cover_design_json: string;
  author_note: string | null;
  source_file_json: string | null;
  paragraphs_json: string;
  tags_json: string;
}

interface HighlightRow {
  id: string;
  work_id: string;
  paragraph_index: number;
  start_offset: number;
  end_offset: number;
  selected_text: string;
  color: string;
  note_type: string | null;
  note: string;
  author_id: string;
  created_at_text: string;
}

interface ReviewRow {
  id: string;
  work_id: string;
  reviewer_id: string;
  created_at_text: string;
  overall_comment: string;
  interview_question: string | null;
  dimensions_json: string | null;
  scores_json: string | null;
  endorsed_tags_json: string;
}

interface ReplyRow {
  id: string;
  parent_type: string;
  parent_id: string;
  work_id: string;
  author_id: string;
  content: string;
  created_at_text: string;
}

interface RecommendationRow {
  id: string;
  category: string;
  title: string;
  creator: string | null;
  reason: string;
  work_id: string | null;
  recommender_id: string;
  created_at_text: string;
}

interface LikeRow {
  id: string;
  target_type: string;
  target_id: string;
  paragraph_index: number;
  user_id: string;
}

async function buildBootstrapPayload(
  db: SqlExecutor,
  viewerId: string | null,
  aiAvailable: boolean
): Promise<WorkshopBootstrapData> {
  
  // Do not expose workshop content to anonymous visitors.
  if (!viewerId) {
    return {
      currentMember: null,
      members: [],
      rounds: [],
      works: [],
      highlights: [],
      reviews: [],
      recommendations: [],
      allTags: [...DEFAULT_QUALITY_TAGS],
      aiAvailable: false
    };
  }
  const [
    memberRows,
    roundRows,
    workRows,
    highlightRows,
    reviewRows,
    replyRows,
    recRows,
    likeRows,
  ] = await Promise.all([
    db.all<MemberRow>(
      'SELECT id, pen_name, avatar_preset, avatar_url, role, city, motto, bio, primary_genre, primary_genres_json, joined_date FROM members ORDER BY created_at ASC LIMIT 200'
    ),
    db.all<RoundRow>(
      'SELECT id, issue_number, title, theme_prompt, status, start_date, deadline, revealed_at, required_reviews_per_work, hero_image, creator_id FROM rounds ORDER BY issue_number DESC LIMIT 50'
    ),
    db.all<WorkRow>(
      'SELECT id, round_id, anonymous_code, title, subtitle, genre, author_id, submitted_at, updated_at, cover_image, cover_caption, cover_design_json, author_note, source_file_json, paragraphs_json, tags_json FROM works ORDER BY created_at DESC LIMIT 300'
    ),
    db.all<HighlightRow>(
      'SELECT id, work_id, paragraph_index, start_offset, end_offset, selected_text, color, note_type, note, author_id, created_at_text FROM highlights ORDER BY paragraph_index ASC, start_offset ASC LIMIT 800'
    ),
    db.all<ReviewRow>(
      'SELECT id, work_id, reviewer_id, created_at_text, overall_comment, interview_question, dimensions_json, scores_json, endorsed_tags_json FROM reviews ORDER BY created_at DESC LIMIT 500'
    ),
    db.all<ReplyRow>(
      'SELECT id, parent_type, parent_id, work_id, author_id, content, created_at_text FROM replies ORDER BY created_at ASC LIMIT 800'
    ),
    db.all<RecommendationRow>(
      'SELECT id, category, title, creator, reason, work_id, recommender_id, created_at_text FROM recommendations ORDER BY created_at DESC LIMIT 300'
    ),
    db.all<LikeRow>(
      'SELECT id, target_type, target_id, paragraph_index, user_id FROM likes LIMIT 2000'
    ),
  ]);

  const members: Member[] = memberRows.map((m) => {
    const parsedGenres = sanitizeGenres(parseJsonSafe<Genre[]>(m.primary_genres_json, []), m.primary_genre);
    return {
      id: m.id,
      penName: m.pen_name,
      avatarPreset: VALID_AVATAR_PRESETS.has(m.avatar_preset as AvatarPreset)
        ? (m.avatar_preset as AvatarPreset)
        : 'ink-green',
      avatarUrl: m.avatar_url || undefined,
      role: m.role || '小组成员',
      city: m.city || '',
      motto: m.motto || '',
      bio: m.bio || '',
      primaryGenre: parsedGenres[0],
      primaryGenres: parsedGenres,
      joinedDate: m.joined_date,
    };
  });

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const currentMember = viewerId ? memberMap.get(viewerId) ?? null : null;

  const rounds: CritiqueRound[] = roundRows.map((r) => ({
    id: r.id,
    issueNumber: r.issue_number,
    title: r.title,
    themePrompt: r.theme_prompt || '',
    status: r.status === 'revealed' ? 'revealed' : 'blind',
    startDate: r.start_date,
    deadline: r.deadline,
    revealedAt: r.revealed_at || undefined,
    requiredReviewsPerWork: r.required_reviews_per_work || 2,
    heroImage: r.hero_image || '',
  }));

  const roundMap = new Map(rounds.map((r) => [r.id, r]));

  const workLikeUsers = new Map<string, string[]>();
  const paragraphLikeUsers = new Map<string, string[]>();
  const highlightLikeUsers = new Map<string, string[]>();
  const recLikeUsers = new Map<string, string[]>();

  for (const lk of likeRows) {
    if (lk.target_type === 'work') {
      const arr = workLikeUsers.get(lk.target_id) ?? [];
      arr.push(lk.user_id);
      workLikeUsers.set(lk.target_id, arr);
    } else if (lk.target_type === 'paragraph') {
      const key = `${lk.target_id}:${lk.paragraph_index}`;
      const arr = paragraphLikeUsers.get(key) ?? [];
      arr.push(lk.user_id);
      paragraphLikeUsers.set(key, arr);
    } else if (lk.target_type === 'highlight') {
      const arr = highlightLikeUsers.get(lk.target_id) ?? [];
      arr.push(lk.user_id);
      highlightLikeUsers.set(lk.target_id, arr);
    } else if (lk.target_type === 'recommendation') {
      const arr = recLikeUsers.get(lk.target_id) ?? [];
      arr.push(lk.user_id);
      recLikeUsers.set(lk.target_id, arr);
    }
  }

  const reviewerAliasForWork = (workId: string, uid: string, authorId: string): string => {
    if (uid === authorId) return '匿名作者本人';
    const num = (stableHash(`${workId}:${uid}`) % 24) + 1;
    return `匿名评议人 ${String(num).padStart(2, '0')}`;
  };

  const rawWorkMap = new Map(workRows.map((w) => [w.id, w]));

  const works: LiteraryWork[] = workRows.map((w) => {
    const round = roundMap.get(w.round_id);
    const isBlind = !round || round.status === 'blind';
    const isOwnWork = Boolean(viewerId && w.author_id === viewerId);
    const realAuthorName = memberMap.get(w.author_id)?.penName ?? '小组成员';
    const likedBy = workLikeUsers.get(w.id) ?? [];
    const paragraphs = parseJsonSafe<string[]>(w.paragraphs_json, []);
    const paragraphLikes: Record<number, { count: number; likedByMe: boolean }> = {};
    paragraphs.forEach((_, idx) => {
      const users = paragraphLikeUsers.get(`${w.id}:${idx}`);
      if (users && users.length > 0) {
        paragraphLikes[idx] = {
          count: users.length,
          likedByMe: Boolean(viewerId && users.includes(viewerId)),
        };
      }
    });

    return {
      id: w.id,
      roundId: w.round_id,
      anonymousCode: w.anonymous_code,
      title: w.title,
      subtitle: w.subtitle || undefined,
      genre: ALL_GENRES.includes(w.genre as Genre) ? (w.genre as Genre) : '散文随笔',
      authorId: isBlind ? undefined : w.author_id,
      authorDisplayName: isBlind ? `匿名稿件 · ${w.anonymous_code}` : realAuthorName,
      isAuthorAnonymous: isBlind,
      isOwnWork,
      submittedAt: w.submitted_at,
      updatedAt: w.updated_at || undefined,
      coverImage: w.cover_image || undefined,
      coverCaption: w.cover_caption || undefined,
      coverDesign: parseJsonSafe<CoverDesign>(w.cover_design_json, buildTitleOnlyCover()),
      authorNote: w.author_note || undefined,
      sourceFile: parseJsonSafe<SourceFileMeta | undefined>(w.source_file_json, undefined),
      paragraphs,
      tags: parseJsonSafe<string[]>(w.tags_json, []),
      likedBy: isBlind ? [] : likedBy,
      likedByMe: Boolean(viewerId && likedBy.includes(viewerId)),
      likesCount: likedBy.length,
      paragraphLikes,
    };
  });

  const repliesByParent = new Map<string, ReplyRow[]>();
  for (const r of replyRows) {
    const key = `${r.parent_type}:${r.parent_id}`;
    const arr = repliesByParent.get(key) ?? [];
    arr.push(r);
    repliesByParent.set(key, arr);
  }

  const highlights: Highlight[] = highlightRows.map((h) => {
    const parentWork = rawWorkMap.get(h.work_id);
    const round = parentWork ? roundMap.get(parentWork.round_id) : undefined;
    const isBlind = !round || round.status === 'blind';
    const isSelf = Boolean(viewerId && h.author_id === viewerId);
    const isWorkAuthor = Boolean(parentWork && h.author_id === parentWork.author_id);
    const realName = memberMap.get(h.author_id)?.penName ?? '小组成员';
    const likedBy = highlightLikeUsers.get(h.id) ?? [];

    const replies: AnnotationReply[] = (repliesByParent.get(`highlight:${h.id}`) ?? []).map(
      (rep) => {
        const repSelf = Boolean(viewerId && rep.author_id === viewerId);
        const repIsWorkAuthor = Boolean(parentWork && rep.author_id === parentWork.author_id);
        const repReal = memberMap.get(rep.author_id)?.penName ?? '小组成员';
        return {
          id: rep.id,
          authorId: isBlind ? undefined : rep.author_id,
          authorDisplayName: isBlind
            ? reviewerAliasForWork(h.work_id, rep.author_id, parentWork?.author_id ?? '')
            : repReal,
          isAnonymous: isBlind,
          isSelf: repSelf,
          isWorkAuthor: repIsWorkAuthor,
          content: rep.content,
          createdAt: rep.created_at_text,
        };
      }
    );

    return {
      id: h.id,
      workId: h.work_id,
      paragraphIndex: h.paragraph_index,
      startOffset: h.start_offset,
      endOffset: h.end_offset,
      selectedText: h.selected_text,
      color: (['amber', 'sage', 'rose'].includes(h.color) ? h.color : 'amber') as HighlightColor,
      noteType: (h.note_type || undefined) as NoteType | undefined,
      note: h.note || undefined,
      authorId: isBlind ? undefined : h.author_id,
      authorDisplayName: isBlind
        ? reviewerAliasForWork(h.work_id, h.author_id, parentWork?.author_id ?? '')
        : realName,
      isAnonymous: isBlind,
      isSelf,
      isWorkAuthor,
      createdAt: h.created_at_text,
      likedBy: isBlind ? [] : likedBy,
      likedByMe: Boolean(viewerId && likedBy.includes(viewerId)),
      likesCount: likedBy.length,
      replies,
    };
  });

  const reviews: PeerReview[] = reviewRows.map((rev) => {
    const parentWork = rawWorkMap.get(rev.work_id);
    const round = parentWork ? roundMap.get(parentWork.round_id) : undefined;
    const isBlind = !round || round.status === 'blind';
    const isSelf = Boolean(viewerId && rev.reviewer_id === viewerId);
    const realName = memberMap.get(rev.reviewer_id)?.penName ?? '小组成员';

    const replies: ReviewReply[] = (repliesByParent.get(`review:${rev.id}`) ?? []).map((rep) => {
      const repSelf = Boolean(viewerId && rep.author_id === viewerId);
      const repIsWorkAuthor = Boolean(parentWork && rep.author_id === parentWork.author_id);
      const repReal = memberMap.get(rep.author_id)?.penName ?? '小组成员';
      return {
        id: rep.id,
        authorId: isBlind ? undefined : rep.author_id,
        authorDisplayName: isBlind
          ? reviewerAliasForWork(rev.work_id, rep.author_id, parentWork?.author_id ?? '')
          : repReal,
        isAnonymous: isBlind,
        isSelf: repSelf,
        isWorkAuthor: repIsWorkAuthor,
        content: rep.content,
        createdAt: rep.created_at_text,
      };
    });

    const dims = parseJsonSafe<LiteraryCritiqueDimensions | undefined>(rev.dimensions_json, undefined);
    const scores = parseJsonSafe<CraftScores | null>(rev.scores_json, null);

    return {
      id: rev.id,
      workId: rev.work_id,
      reviewerId: isBlind ? undefined : rev.reviewer_id,
      reviewerDisplayName: isBlind
        ? reviewerAliasForWork(rev.work_id, rev.reviewer_id, parentWork?.author_id ?? '')
        : realName,
      isAnonymous: isBlind,
      isSelf,
      createdAt: rev.created_at_text,
      overallComment: rev.overall_comment,
      interviewQuestion: rev.interview_question || undefined,
      dimensions: dims && Object.keys(dims).length > 0 ? dims : undefined,
      scores,
      endorsedTags: parseJsonSafe<string[]>(rev.endorsed_tags_json, []),
      replies,
    };
  });

  const recommendations: WorkRecommendation[] = recRows.map((rec) => {
    const parentWork = rec.work_id ? rawWorkMap.get(rec.work_id) : undefined;
    const round = parentWork ? roundMap.get(parentWork.round_id) : undefined;
    const isBlind = Boolean(parentWork && (!round || round.status === 'blind'));
    const isSelf = Boolean(viewerId && rec.recommender_id === viewerId);
    const realName = memberMap.get(rec.recommender_id)?.penName ?? '小组成员';
    const likedBy = recLikeUsers.get(rec.id) ?? [];

    return {
      id: rec.id,
      category: ALL_RECOMMENDATION_CATEGORIES.includes(rec.category as RecommendationCategory)
        ? (rec.category as RecommendationCategory)
        : '书籍',
      title: rec.title,
      creator: rec.creator || undefined,
      reason: rec.reason,
      workId: rec.work_id || undefined,
      workTitle: parentWork?.title,
      recommenderId: isBlind ? undefined : rec.recommender_id,
      recommenderDisplayName: isBlind
        ? reviewerAliasForWork(rec.work_id || '', rec.recommender_id, parentWork?.author_id ?? '')
        : realName,
      isAnonymous: isBlind,
      isSelf,
      createdAt: rec.created_at_text,
      likedByMe: Boolean(viewerId && likedBy.includes(viewerId)),
      likesCount: likedBy.length,
    };
  });

  const tagSet = new Set<string>(DEFAULT_QUALITY_TAGS);
  works.forEach((w) => w.tags.forEach((t) => tagSet.add(t)));
  reviews.forEach((r) => r.endorsedTags.forEach((t) => tagSet.add(t)));

  return {
    currentMember,
    members,
    rounds,
    works,
    highlights,
    reviews,
    recommendations,
    allTags: Array.from(tagSet),
    aiAvailable,
  };
}

// ---------- Auth Resolution ----------

async function resolveViewer(
  request: Request,
  env: HandlerRuntimeEnv
): Promise<{ id: string; role: string; email: string } | null> {
  const authHeader = request.headers.get('authorization');
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(request.headers.get('cookie'));
    token = cookies[COOKIE_NAME] || null;
  }
  if (!token) return null;

  const sub = await verifySessionToken(token, env.sessionSecret);
  if (!sub) return null;
  return env.db.first<{ id: string; role: string; email: string }>(
    'SELECT id, role, email FROM members WHERE id = ?',
    [sub]
  );
}

// ---------- Main Unified API Router ----------

export async function handleWorkshopApi(
  request: Request,
  env: HandlerRuntimeEnv
): Promise<Response> {
  await ensureSchema(env.db);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const isHttps = env.isHttps ?? url.protocol === 'https:';
  const aiAvailable = isGeminiConfigured(env.geminiApiKey);

  // Health & status
  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse({ ok: true, engine: 'cloudflare-d1-sqlite' });
  }
  if (method === 'GET' && pathname === '/api/ai/status') {
    return jsonResponse({ aiAvailable });
  }

  // CSRF header guard on all state-changing routes
  if (method !== 'GET' && method !== 'HEAD') {
    if (request.headers.get('x-requested-with') !== 'zhijian-client') {
      return jsonResponse({ error: '无效的请求来源头，请刷新页面重试。' }, 403);
    }
  }

  const readJson = async <T = Record<string, unknown>>(): Promise<T> => {
    try {
      return (await request.json()) as T;
    } catch {
      return {} as T;
    }
  };

  // ---------- Bootstrap ----------
  if (method === 'GET' && pathname === '/api/bootstrap') {
    const viewer = await resolveViewer(request, env);
    const data = await buildBootstrapPayload(env.db, viewer?.id ?? null, aiAvailable);
    return jsonResponse(data);
  }

  // ---------- Auth Routes (Invitation-only registration) ----------
  if (method === 'POST' && pathname === '/api/auth/register') {
    const supplied = request.headers.get('X-Registration-Invite-Code')?.trim() ?? '';
    const count = await env.db.first<{ c: number }>('SELECT COUNT(*) AS c FROM members');
    if (!count) return jsonResponse({ error: '暂时无法验证注册状态。' }, 503);
    const isFirstUser = count.c === 0;
    const expected = (isFirstUser ? env.adminSetupToken : env.registrationInviteCode)?.trim() ?? '';
    // The initial admin token and the regular invitation are distinct capabilities.
    if (!expected || expected.length < (isFirstUser ? 32 : 16) ||
        (env.adminSetupToken?.trim() === env.registrationInviteCode?.trim())) {
      return jsonResponse({ error: '当前暂未开放注册，请联系发起人。' }, 403);
    }
    if (!supplied || supplied !== expected) {
      return jsonResponse({ error: '邀请码无效，请联系发起人获取正确的邀请码。' }, 403);
    }
    if (!isFirstUser && !(await env.db.first<{ id: string }>(
      "SELECT id FROM members WHERE role = '发起人' LIMIT 1"
    ))) {
      return jsonResponse({ error: '小组尚未完成管理员初始化。' }, 403);
    }
    const body = await readJson<{
      email?: unknown;
      password?: unknown;
      penName?: unknown;
      avatarPreset?: unknown;
      avatarUrl?: unknown;
      motto?: unknown;
      primaryGenres?: unknown;
      city?: unknown;
    }>();

    const cleanEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const cleanPass = typeof body.password === 'string' ? body.password : '';
    const cleanName = typeof body.penName === 'string' ? body.penName.trim() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
      return jsonResponse({ error: '请输入有效的电子邮箱（支持 QQ、163、Outlook 等）。' }, 400);
    }
    if (cleanPass.length < 6 || cleanPass.length > 72) {
      return jsonResponse({ error: '登录密码长度需为 6–72 位字符。' }, 400);
    }
    if (cleanName.length < 1 || cleanName.length > 24) {
      return jsonResponse({ error: '作者笔名需为 1–24 个字符。' }, 400);
    }

    const dupEmail = await env.db.first<{ id: string }>(
      'SELECT id FROM members WHERE email = ?',
      [cleanEmail]
    );
    if (dupEmail) {
      return jsonResponse({ error: '该邮箱已注册，请直接切换到「邮箱登录」。' }, 409);
    }

    const role = isFirstUser ? '发起人' : '小组成员';

    const preset: AvatarPreset = VALID_AVATAR_PRESETS.has(body.avatarPreset as AvatarPreset)
      ? (body.avatarPreset as AvatarPreset)
      : 'ink-green';
    const safeAvatarUrl = sanitizeAvatarUrl(body.avatarUrl);
    const genres = sanitizeGenres(body.primaryGenres);
    const cleanMotto = typeof body.motto === 'string' ? body.motto.trim().slice(0, 80) : '';
    const cleanCity = typeof body.city === 'string' ? body.city.trim().slice(0, 24) : '';
    const id = makeId('m');
    const passwordHash = await hashPassword(cleanPass);

    await env.db.run(
      `INSERT INTO members (
        id, email, password_hash, pen_name, avatar_preset, avatar_url, role,
        city, motto, bio, primary_genre, primary_genres_json, joined_date, created_at
      ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE ${isFirstUser
          ? 'NOT EXISTS (SELECT 1 FROM members)'
          : "EXISTS (SELECT 1 FROM members WHERE role = '发起人')"}
        ON CONFLICT(email) DO NOTHING`,
      [
        id,
        cleanEmail,
        passwordHash,
        cleanName,
        preset,
        safeAvatarUrl,
        role,
        cleanCity,
        cleanMotto,
        cleanMotto,
        genres[0],
        JSON.stringify(genres),
        formatTodayDate(),
        Date.now(),
      ]
    );

    // A conditional INSERT prevents two simultaneous initializations from both becoming admin.
    if (!(await env.db.first<{ id: string }>('SELECT id FROM members WHERE id = ?', [id]))) {
      return jsonResponse({ error: '注册状态已变化或邮箱已注册，请刷新后重试。' }, 409);
    }

    const token = await signSessionToken(id, env.sessionSecret);
    const data = await buildBootstrapPayload(env.db, id, aiAvailable);
    return jsonResponse({ token, data }, 201, {
      'Set-Cookie': buildSessionCookie(token, isHttps),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJson<{ email?: unknown; password?: unknown }>();
    const cleanEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const cleanPass = typeof body.password === 'string' ? body.password : '';

    if (!cleanEmail || !cleanPass) {
      return jsonResponse({ error: '请输入电子邮箱与密码。' }, 400);
    }

    const row = await env.db.first<MemberRow>(
      'SELECT id, email, password_hash, pen_name FROM members WHERE email = ?',
      [cleanEmail]
    );
    if (!row || !(await verifyPassword(cleanPass, row.password_hash))) {
      return jsonResponse({ error: '邮箱或密码不正确，请检查后重试。' }, 401);
    }

    const token = await signSessionToken(row.id, env.sessionSecret);
    const data = await buildBootstrapPayload(env.db, row.id, aiAvailable);
    return jsonResponse({ token, data }, 200, {
      'Set-Cookie': buildSessionCookie(token, isHttps),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const data = await buildBootstrapPayload(env.db, null, aiAvailable);
    return jsonResponse({ data }, 200, {
      'Set-Cookie': buildClearCookie(isHttps),
    });
  }

  // ---------- Stateless AI Routes (available for authenticated & authoring helpers) ----------
  if (method === 'POST' && pathname === '/api/ai/analyze-work') {
    const body = await readJson<{ paragraphs?: unknown; title?: unknown }>();
    const cleanParas = Array.isArray(body.paragraphs)
      ? body.paragraphs.map((p) => String(p).trim()).filter(Boolean).slice(0, 120)
      : [];
    if (cleanParas.length === 0) {
      return jsonResponse({ error: '请先输入或上传作品正文。' }, 400);
    }
    const result = await analyzeWork(
      env.geminiApiKey,
      cleanParas,
      typeof body.title === 'string' ? body.title : undefined
    );
    return jsonResponse(result);
  }

  if (method === 'POST' && pathname === '/api/ai/suggest-tags') {
    const body = await readJson<{ title?: unknown; paragraphs?: unknown; commentText?: unknown }>();
    const cleanParas = Array.isArray(body.paragraphs)
      ? body.paragraphs.map((p) => String(p).trim()).filter(Boolean).slice(0, 120)
      : [];
    const cleanTitle =
      typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : '无题';
    const result = await suggestCraftTags(
      env.geminiApiKey,
      cleanTitle,
      cleanParas,
      typeof body.commentText === 'string' ? body.commentText.slice(0, 2000) : undefined
    );
    return jsonResponse(result);
  }

  // ---------- Protected Routes Below Require Valid Session ----------
  const viewer = await resolveViewer(request, env);
  if (!viewer) {
    return jsonResponse({ error: '请先使用邮箱登录 InkPages 后再执行此操作。' }, 401);
  }

  const isAdmin = viewer.role === '发起人';

  // Update Author Profile
  if (method === 'PUT' && pathname === '/api/auth/profile') {
    const body = await readJson<{
      penName?: unknown;
      avatarPreset?: unknown;
      avatarUrl?: unknown;
      motto?: unknown;
      bio?: unknown;
      primaryGenres?: unknown;
      city?: unknown;
    }>();

    const current = await env.db.first<MemberRow>(
      'SELECT * FROM members WHERE id = ?',
      [viewer.id]
    );
    if (!current) return jsonResponse({ error: '未找到当前作者档案。' }, 404);

    const nextName =
      typeof body.penName === 'string' && body.penName.trim().length >= 1 && body.penName.trim().length <= 24
        ? body.penName.trim()
        : current.pen_name;
    const nextPreset: AvatarPreset = VALID_AVATAR_PRESETS.has(body.avatarPreset as AvatarPreset)
      ? (body.avatarPreset as AvatarPreset)
      : (current.avatar_preset as AvatarPreset);
    const nextAvatarUrl =
      body.avatarUrl === null
        ? null
        : body.avatarUrl !== undefined
          ? sanitizeAvatarUrl(body.avatarUrl)
          : current.avatar_url;
    const nextMotto =
      typeof body.motto === 'string' ? body.motto.trim().slice(0, 80) : current.motto;
    const nextBio =
      typeof body.bio === 'string' ? body.bio.trim().slice(0, 200) : current.bio;
    const nextGenres =
      body.primaryGenres !== undefined
        ? sanitizeGenres(body.primaryGenres)
        : sanitizeGenres(parseJsonSafe<Genre[]>(current.primary_genres_json, []), current.primary_genre);
    const nextCity =
      typeof body.city === 'string' ? body.city.trim().slice(0, 24) : current.city;

    await env.db.run(
      `UPDATE members
       SET pen_name = ?, avatar_preset = ?, avatar_url = ?, motto = ?, bio = ?, primary_genre = ?, primary_genres_json = ?, city = ?
       WHERE id = ?`,
      [
        nextName,
        nextPreset,
        nextAvatarUrl,
        nextMotto,
        nextBio,
        nextGenres[0],
        JSON.stringify(nextGenres),
        nextCity,
        viewer.id,
      ]
    );

    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data });
  }

  // Explicit Starter Issue Seeding (4 Classic Literary Works)
  if (method === 'POST' && pathname === '/api/seed-starter') {
    const r = STARTER_ROUNDS[0];
    const existingRound = await env.db.first<{ id: string }>('SELECT id FROM rounds WHERE id = ?', [
      r.id,
    ]);
    if (!existingRound) {
      await env.db.run(
        `INSERT INTO rounds (id, issue_number, title, theme_prompt, status, start_date, deadline, revealed_at, required_reviews_per_work, hero_image, creator_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          r.issueNumber,
          r.title,
          r.themePrompt,
          r.status,
          r.startDate,
          r.deadline,
          r.revealedAt || null,
          r.requiredReviewsPerWork,
          r.heroImage,
          viewer.id,
          Date.now(),
        ]
      );
    }

    for (let i = 0; i < STARTER_WORKS.length; i += 1) {
      const w = STARTER_WORKS[i];
      const existingWork = await env.db.first<{ id: string; author_id: string }>(
        'SELECT id, author_id FROM works WHERE id = ?',
        [w.id]
      );
      if (!existingWork) {
        await env.db.run(
          `INSERT INTO works (
            id, round_id, anonymous_code, title, subtitle, genre, author_id, submitted_at,
            cover_caption, cover_design_json, author_note, paragraphs_json, tags_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            w.id,
            w.roundId,
            w.anonymousCode,
            w.title,
            w.subtitle || null,
            w.genre,
            viewer.id,
            w.submittedAt,
            w.coverCaption || null,
            JSON.stringify(w.coverDesign),
            w.authorNote || null,
            JSON.stringify(w.paragraphs),
            JSON.stringify(w.tags),
            Date.now() + i,
          ]
        );
      } else if (existingWork.author_id === viewer.id || isAdmin) {
        await env.db.run(
          `UPDATE works
           SET title = ?, subtitle = ?, genre = ?, cover_caption = ?, cover_design_json = ?,
               author_note = ?, paragraphs_json = ?, tags_json = ?, updated_at = ?
           WHERE id = ?`,
          [
            w.title,
            w.subtitle || null,
            w.genre,
            w.coverCaption || null,
            JSON.stringify(w.coverDesign),
            w.authorNote || null,
            JSON.stringify(w.paragraphs),
            JSON.stringify(w.tags),
            formatNowTimestamp(),
            w.id,
          ]
        );
      }
    }

    for (let i = 0; i < STARTER_REVIEWS.length; i += 1) {
      const rev = STARTER_REVIEWS[i];
      const exists = await env.db.first<{ id: string }>('SELECT id FROM reviews WHERE id = ?', [
        rev.id,
      ]);
      if (!exists) {
        await env.db.run(
          `INSERT INTO reviews (id, work_id, reviewer_id, created_at_text, overall_comment, interview_question, endorsed_tags_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rev.id,
            rev.workId,
            viewer.id,
            rev.createdAtText,
            rev.overallComment,
            rev.interviewQuestion || null,
            JSON.stringify(rev.endorsedTags),
            Date.now() + i,
          ]
        );
      }
    }

    for (let i = 0; i < STARTER_RECOMMENDATIONS.length; i += 1) {
      const rec = STARTER_RECOMMENDATIONS[i];
      const exists = await env.db.first<{ id: string }>(
        'SELECT id FROM recommendations WHERE id = ?',
        [rec.id]
      );
      if (!exists) {
        await env.db.run(
          `INSERT INTO recommendations (id, category, title, creator, reason, work_id, recommender_id, created_at_text, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.id,
            rec.category,
            rec.title,
            rec.creator || null,
            rec.reason,
            rec.workId || null,
            viewer.id,
            rec.createdAtText,
            Date.now() + i,
          ]
        );
      }
    }

    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  // ---------- Works CRUD ----------
  if (method === 'POST' && pathname === '/api/works') {
    const body = await readJson<{
      roundId?: unknown;
      title?: unknown;
      subtitle?: unknown;
      genre?: unknown;
      authorNote?: unknown;
      sourceFile?: unknown;
      paragraphs?: unknown;
      tags?: unknown;
      autoCover?: unknown;
    }>();

    const cleanParas = Array.isArray(body.paragraphs)
      ? body.paragraphs.map((p) => String(p).trim().slice(0, 8000)).filter(Boolean).slice(0, 200)
      : [];
    if (cleanParas.length === 0) {
      return jsonResponse({ error: '请至少提供一段正文内容。' }, 400);
    }

    let targetRoundId = typeof body.roundId === 'string' ? body.roundId.trim() : '';
    const existingRound = targetRoundId
      ? await env.db.first<{ id: string }>('SELECT id FROM rounds WHERE id = ?', [targetRoundId])
      : null;

    if (!existingRound) {
      const fallbackRound = await env.db.first<{ id: string }>(
        "SELECT id FROM rounds ORDER BY CASE WHEN status = 'blind' THEN 0 ELSE 1 END, issue_number DESC LIMIT 1"
      );
      if (fallbackRound) {
        targetRoundId = fallbackRound.id;
      } else {
        targetRoundId = makeId('round');
        await env.db.run(
          `INSERT INTO rounds (id, issue_number, title, theme_prompt, status, start_date, deadline, revealed_at, required_reviews_per_work, hero_image, creator_id, created_at)
           VALUES (?, 1, '第一期自由互评', '不限体裁与主题，所有来稿与评议在揭晓前保持双盲匿名。', 'blind', ?, ?, NULL, 2, '', ?, ?)`,
          [targetRoundId, formatTodayDate(), formatTodayDate(30), viewer.id, Date.now()]
        );
      }
    }

    const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
    const rawGenre = ALL_GENRES.includes(body.genre as Genre) ? (body.genre as Genre) : undefined;
    let finalTitle = rawTitle;
    let finalGenre: Genre = rawGenre ?? '散文随笔';
    let finalSubtitle =
      typeof body.subtitle === 'string' && body.subtitle.trim()
        ? body.subtitle.trim().slice(0, 120)
        : undefined;
    let finalTags = sanitizeTags(body.tags);

    if (!finalTitle || !rawGenre || finalTags.length === 0) {
      const analyzed = await analyzeWork(env.geminiApiKey, cleanParas, rawTitle || undefined);
      if (!finalTitle) finalTitle = analyzed.title;
      if (!rawGenre) finalGenre = analyzed.genre;
      if (!finalSubtitle && analyzed.subtitle) finalSubtitle = analyzed.subtitle;
      if (finalTags.length === 0) finalTags = analyzed.tags;
    }

    const countRow = await env.db.first<{ c: number }>(
      'SELECT COUNT(*) as c FROM works WHERE round_id = ?',
      [targetRoundId]
    );
    const anonymousCode = HEAVENLY_STEMS[(countRow?.c ?? 0) % HEAVENLY_STEMS.length];

    const coverResult =
      body.autoCover === false
        ? { coverDesign: buildTitleOnlyCover(), usedAi: false }
        : await generateEditorialCover(env.geminiApiKey, finalTitle, finalGenre, cleanParas);

    const sf = body.sourceFile as Partial<SourceFileMeta> | undefined;
    const safeSourceFile =
      sf && typeof sf === 'object' && typeof sf.name === 'string'
        ? {
            name: String(sf.name).slice(0, 120),
            format: ['word', 'pdf', 'text'].includes(String(sf.format)) ? sf.format : 'text',
            sizeBytes: Math.max(0, Number(sf.sizeBytes) || 0),
            ...(sf.pageCount ? { pageCount: Math.max(0, Number(sf.pageCount)) } : {}),
          }
        : null;

    const workId = makeId('work');
    await env.db.run(
      `INSERT INTO works (
        id, round_id, anonymous_code, title, subtitle, genre, author_id, submitted_at,
        cover_caption, cover_design_json, author_note, source_file_json, paragraphs_json, tags_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workId,
        targetRoundId,
        anonymousCode,
        finalTitle.slice(0, 80),
        finalSubtitle ?? null,
        finalGenre,
        viewer.id,
        formatTodayDate(),
        coverResult.usedAi ? 'AI 极简装帧' : null,
        JSON.stringify(coverResult.coverDesign),
        typeof body.authorNote === 'string' && body.authorNote.trim()
          ? body.authorNote.trim().slice(0, 500)
          : null,
        safeSourceFile ? JSON.stringify(safeSourceFile) : null,
        JSON.stringify(cleanParas),
        JSON.stringify(finalTags),
        Date.now(),
      ]
    );

    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ workId, usedAiCover: coverResult.usedAi, data }, 201);
  }

  // Match /api/works/:id and sub-actions
  const workMatch = pathname.match(/^\/api\/works\/([^/]+)(?:\/([^/]+))?$/);
  if (workMatch) {
    const workId = decodeURIComponent(workMatch[1]);
    const action = workMatch[2];

    if (method === 'PUT' && !action) {
      const existing = await env.db.first<WorkRow>('SELECT * FROM works WHERE id = ?', [workId]);
      if (!existing) return jsonResponse({ error: '未找到该作品。' }, 404);
      if (existing.author_id !== viewer.id && !isAdmin) {
        return jsonResponse({ error: '仅作品原作者本人可以修改此稿件。' }, 403);
      }

      const body = await readJson<{
        title?: unknown;
        subtitle?: unknown;
        genre?: unknown;
        authorNote?: unknown;
        paragraphs?: unknown;
        tags?: unknown;
        clearCoverToTitleOnly?: unknown;
      }>();

      const cleanParas = Array.isArray(body.paragraphs)
        ? body.paragraphs.map((p) => String(p).trim().slice(0, 8000)).filter(Boolean).slice(0, 200)
        : null;
      if (cleanParas && cleanParas.length === 0) {
        return jsonResponse({ error: '正文内容不能为空。' }, 400);
      }

      const nextTitle =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : existing.title;
      const nextGenre: Genre = ALL_GENRES.includes(body.genre as Genre)
        ? (body.genre as Genre)
        : (existing.genre as Genre);
      const nextSubtitle =
        typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) || null : null;
      const nextAuthorNote =
        typeof body.authorNote === 'string' ? body.authorNote.trim().slice(0, 500) || null : null;
      const nextTags = sanitizeTags(body.tags);

      if (body.clearCoverToTitleOnly) {
        await env.db.run(
          `UPDATE works
           SET title = ?, subtitle = ?, genre = ?, author_note = ?,
               paragraphs_json = COALESCE(?, paragraphs_json),
               tags_json = ?, cover_image = NULL, cover_caption = NULL,
               cover_design_json = ?, updated_at = ?
           WHERE id = ?`,
          [
            nextTitle,
            nextSubtitle,
            nextGenre,
            nextAuthorNote,
            cleanParas ? JSON.stringify(cleanParas) : null,
            JSON.stringify(nextTags),
            JSON.stringify(buildTitleOnlyCover()),
            formatNowTimestamp(),
            workId,
          ]
        );
      } else {
        await env.db.run(
          `UPDATE works
           SET title = ?, subtitle = ?, genre = ?, author_note = ?,
               paragraphs_json = COALESCE(?, paragraphs_json),
               tags_json = ?, updated_at = ?
           WHERE id = ?`,
          [
            nextTitle,
            nextSubtitle,
            nextGenre,
            nextAuthorNote,
            cleanParas ? JSON.stringify(cleanParas) : null,
            JSON.stringify(nextTags),
            formatNowTimestamp(),
            workId,
          ]
        );
      }

      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }

    if (method === 'POST' && action === 'regenerate-cover') {
      const existing = await env.db.first<WorkRow>('SELECT * FROM works WHERE id = ?', [workId]);
      if (!existing) return jsonResponse({ error: '未找到该作品。' }, 404);
      if (existing.author_id !== viewer.id && !isAdmin) {
        return jsonResponse({ error: '仅作品原作者可以重新生成封面。' }, 403);
      }

      const paragraphs = parseJsonSafe<string[]>(existing.paragraphs_json, []);
      const result = await generateEditorialCover(
        env.geminiApiKey,
        existing.title,
        existing.genre as Genre,
        paragraphs
      );
      await env.db.run(
        'UPDATE works SET cover_image = NULL, cover_caption = ?, cover_design_json = ?, updated_at = ? WHERE id = ?',
        [
          result.usedAi ? 'AI 极简装帧' : null,
          JSON.stringify(result.coverDesign),
          formatNowTimestamp(),
          workId,
        ]
      );
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ usedAi: result.usedAi, coverDesign: result.coverDesign, data });
    }

    if (method === 'POST' && action === 'like') {
      const existing = await env.db.first<{ id: string }>('SELECT id FROM works WHERE id = ?', [
        workId,
      ]);
      if (!existing) return jsonResponse({ error: '未找到该作品。' }, 404);
      const likeId = `work_${workId}_${viewer.id}`;
      const hasLike = await env.db.first<{ id: string }>('SELECT id FROM likes WHERE id = ?', [
        likeId,
      ]);
      if (hasLike) {
        await env.db.run('DELETE FROM likes WHERE id = ?', [likeId]);
      } else {
        await env.db.run(
          'INSERT INTO likes (id, target_type, target_id, paragraph_index, user_id, created_at) VALUES (?, ?, ?, -1, ?, ?)',
          [likeId, 'work', workId, viewer.id, Date.now()]
        );
      }
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }

    if (method === 'POST' && action === 'paragraph-like') {
      const body = await readJson<{ paragraphIndex?: unknown }>();
      const idx = Number(body.paragraphIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx > 200) {
        return jsonResponse({ error: '无效的段落索引。' }, 400);
      }
      const existing = await env.db.first<{ id: string }>('SELECT id FROM works WHERE id = ?', [
        workId,
      ]);
      if (!existing) return jsonResponse({ error: '未找到该作品。' }, 404);
      const likeId = `paragraph_${workId}_${idx}_${viewer.id}`;
      const hasLike = await env.db.first<{ id: string }>('SELECT id FROM likes WHERE id = ?', [
        likeId,
      ]);
      if (hasLike) {
        await env.db.run('DELETE FROM likes WHERE id = ?', [likeId]);
      } else {
        await env.db.run(
          'INSERT INTO likes (id, target_type, target_id, paragraph_index, user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [likeId, 'paragraph', workId, idx, viewer.id, Date.now()]
        );
      }
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }
  }

  // ---------- Highlights & Replies ----------
  if (method === 'POST' && pathname === '/api/highlights') {
    const body = await readJson<{
      workId?: unknown;
      paragraphIndex?: unknown;
      startOffset?: unknown;
      endOffset?: unknown;
      selectedText?: unknown;
      color?: unknown;
      noteType?: unknown;
      note?: unknown;
    }>();
    const workId = typeof body.workId === 'string' ? body.workId.trim() : '';
    const workExists = await env.db.first<{ id: string }>('SELECT id FROM works WHERE id = ?', [
      workId,
    ]);
    if (!workExists) return jsonResponse({ error: '未找到指定作品。' }, 404);

    const cleanText =
      typeof body.selectedText === 'string' ? body.selectedText.trim().slice(0, 600) : '';
    if (!cleanText) return jsonResponse({ error: '划线文本不能为空。' }, 400);

    const safeColor: HighlightColor = ['amber', 'sage', 'rose'].includes(String(body.color))
      ? (body.color as HighlightColor)
      : 'amber';
    const safeType: NoteType | null = ['appreciation', 'suggestion', 'question'].includes(
      String(body.noteType)
    )
      ? (body.noteType as NoteType)
      : null;

    await env.db.run(
      `INSERT INTO highlights (
        id, work_id, paragraph_index, start_offset, end_offset, selected_text,
        color, note_type, note, author_id, created_at_text, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('hl'),
        workId,
        Math.max(0, Math.min(200, Math.round(Number(body.paragraphIndex) || 0))),
        Math.max(0, Math.min(20000, Math.round(Number(body.startOffset) || 0))),
        Math.max(1, Math.min(20600, Math.round(Number(body.endOffset) || 1))),
        cleanText,
        safeColor,
        safeType,
        typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '',
        viewer.id,
        formatNowTimestamp(),
        Date.now(),
      ]
    );
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  const hlMatch = pathname.match(/^\/api\/highlights\/([^/]+)(?:\/([^/]+))?$/);
  if (hlMatch) {
    const hlId = decodeURIComponent(hlMatch[1]);
    const action = hlMatch[2];

    if (method === 'DELETE' && !action) {
      const row = await env.db.first<{ id: string; author_id: string }>(
        'SELECT id, author_id FROM highlights WHERE id = ?',
        [hlId]
      );
      if (!row) return jsonResponse({ error: '未找到该条划线。' }, 404);
      if (row.author_id !== viewer.id && !isAdmin) {
        return jsonResponse({ error: '仅可删除自己发布的划线批注。' }, 403);
      }
      await env.db.run('DELETE FROM highlights WHERE id = ?', [hlId]);
      await env.db.run("DELETE FROM replies WHERE parent_type = 'highlight' AND parent_id = ?", [
        hlId,
      ]);
      await env.db.run("DELETE FROM likes WHERE target_type = 'highlight' AND target_id = ?", [
        hlId,
      ]);
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }

    if (method === 'POST' && action === 'like') {
      const row = await env.db.first<{ id: string }>('SELECT id FROM highlights WHERE id = ?', [
        hlId,
      ]);
      if (!row) return jsonResponse({ error: '未找到该条批注。' }, 404);
      const likeId = `highlight_${hlId}_${viewer.id}`;
      const hasLike = await env.db.first<{ id: string }>('SELECT id FROM likes WHERE id = ?', [
        likeId,
      ]);
      if (hasLike) {
        await env.db.run('DELETE FROM likes WHERE id = ?', [likeId]);
      } else {
        await env.db.run(
          'INSERT INTO likes (id, target_type, target_id, paragraph_index, user_id, created_at) VALUES (?, ?, ?, -1, ?, ?)',
          [likeId, 'highlight', hlId, viewer.id, Date.now()]
        );
      }
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }

    if (method === 'POST' && action === 'replies') {
      const body = await readJson<{ content?: unknown }>();
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 800) : '';
      if (!content) return jsonResponse({ error: '回复内容不能为空。' }, 400);
      const parent = await env.db.first<{ id: string; work_id: string }>(
        'SELECT id, work_id FROM highlights WHERE id = ?',
        [hlId]
      );
      if (!parent) return jsonResponse({ error: '未找到该条批注。' }, 404);

      await env.db.run(
        `INSERT INTO replies (id, parent_type, parent_id, work_id, author_id, content, created_at_text, created_at)
         VALUES (?, 'highlight', ?, ?, ?, ?, ?, ?)`,
        [makeId('rep'), hlId, parent.work_id, viewer.id, content, formatNowTimestamp(), Date.now()]
      );
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data }, 201);
    }
  }

  // ---------- Peer Reviews & Replies ----------
  if (method === 'POST' && pathname === '/api/reviews') {
    const body = await readJson<{
      workId?: unknown;
      overallComment?: unknown;
      interviewQuestion?: unknown;
      dimensions?: unknown;
      scores?: unknown;
      endorsedTags?: unknown;
    }>();
    const workId = typeof body.workId === 'string' ? body.workId.trim() : '';
    const workExists = await env.db.first<{ id: string }>('SELECT id FROM works WHERE id = ?', [
      workId,
    ]);
    if (!workExists) return jsonResponse({ error: '未找到指定作品。' }, 404);

    const cleanOverall =
      typeof body.overallComment === 'string' ? body.overallComment.trim().slice(0, 4000) : '';
    const cleanQuestion =
      typeof body.interviewQuestion === 'string' ? body.interviewQuestion.trim().slice(0, 600) : '';

    const cleanDims: LiteraryCritiqueDimensions = {};
    if (body.dimensions && typeof body.dimensions === 'object') {
      const rawDims = body.dimensions as Record<string, unknown>;
      for (const key of ['language', 'structure', 'emotion', 'thought', 'suggestions'] as const) {
        if (typeof rawDims[key] === 'string' && rawDims[key].trim()) {
          cleanDims[key] = rawDims[key].trim().slice(0, 1000);
        }
      }
    }

    if (!cleanOverall && !cleanQuestion && Object.keys(cleanDims).length === 0) {
      return jsonResponse({ error: '请填写评议感想、致作者一问或至少一项文学分项细评。' }, 400);
    }

    let cleanScores: CraftScores | null = null;
    if (body.scores && typeof body.scores === 'object') {
      const s = body.scores as Record<string, unknown>;
      const clamp = (v: unknown) => Math.min(5, Math.max(1, Number((Number(v) || 4.5).toFixed(1))));
      cleanScores = {
        language: clamp(s.language),
        structure: clamp(s.structure),
        emotion: clamp(s.emotion),
        depth: clamp(s.depth),
      };
    }

    await env.db.run(
      `INSERT INTO reviews (
        id, work_id, reviewer_id, created_at_text, overall_comment, interview_question,
        dimensions_json, scores_json, endorsed_tags_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('rev'),
        workId,
        viewer.id,
        formatNowTimestamp(),
        cleanOverall,
        cleanQuestion || null,
        Object.keys(cleanDims).length > 0 ? JSON.stringify(cleanDims) : null,
        cleanScores ? JSON.stringify(cleanScores) : null,
        JSON.stringify(sanitizeTags(body.endorsedTags)),
        Date.now(),
      ]
    );
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  const revReplyMatch = pathname.match(/^\/api\/reviews\/([^/]+)\/replies$/);
  if (method === 'POST' && revReplyMatch) {
    const revId = decodeURIComponent(revReplyMatch[1]);
    const body = await readJson<{ content?: unknown }>();
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 800) : '';
    if (!content) return jsonResponse({ error: '回应内容不能为空。' }, 400);
    const parent = await env.db.first<{ id: string; work_id: string }>(
      'SELECT id, work_id FROM reviews WHERE id = ?',
      [revId]
    );
    if (!parent) return jsonResponse({ error: '未找到该条评议。' }, 404);

    await env.db.run(
      `INSERT INTO replies (id, parent_type, parent_id, work_id, author_id, content, created_at_text, created_at)
       VALUES (?, 'review', ?, ?, ?, ?, ?, ?)`,
      [makeId('rep'), revId, parent.work_id, viewer.id, content, formatNowTimestamp(), Date.now()]
    );
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  // ---------- Recommendations ----------
  if (method === 'POST' && pathname === '/api/recommendations') {
    const body = await readJson<{
      category?: unknown;
      title?: unknown;
      creator?: unknown;
      reason?: unknown;
      workId?: unknown;
    }>();
    const cleanTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
    const cleanReason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1200) : '';
    const cleanCreator = typeof body.creator === 'string' ? body.creator.trim().slice(0, 60) : '';
    const safeCat: RecommendationCategory = ALL_RECOMMENDATION_CATEGORIES.includes(
      body.category as RecommendationCategory
    )
      ? (body.category as RecommendationCategory)
      : '书籍';

    if (!cleanTitle) return jsonResponse({ error: '请填写推荐作品的名称。' }, 400);
    if (!cleanReason) return jsonResponse({ error: '请简述推荐理由或感受。' }, 400);

    let linkedWorkId: string | null = null;
    if (typeof body.workId === 'string' && body.workId.trim()) {
      const exists = await env.db.first<{ id: string }>('SELECT id FROM works WHERE id = ?', [
        body.workId.trim(),
      ]);
      if (exists) linkedWorkId = exists.id;
    }

    await env.db.run(
      `INSERT INTO recommendations (id, category, title, creator, reason, work_id, recommender_id, created_at_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        makeId('rec'),
        safeCat,
        cleanTitle,
        cleanCreator || null,
        cleanReason,
        linkedWorkId,
        viewer.id,
        formatNowTimestamp(),
        Date.now(),
      ]
    );
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  const recMatch = pathname.match(/^\/api\/recommendations\/([^/]+)(?:\/([^/]+))?$/);
  if (recMatch) {
    const recId = decodeURIComponent(recMatch[1]);
    const action = recMatch[2];

    if (method === 'DELETE' && !action) {
      const row = await env.db.first<{ id: string; recommender_id: string }>(
        'SELECT id, recommender_id FROM recommendations WHERE id = ?',
        [recId]
      );
      if (!row) return jsonResponse({ error: '未找到该条推荐。' }, 404);
      if (row.recommender_id !== viewer.id && !isAdmin) {
        return jsonResponse({ error: '仅可删除自己发布的推荐。' }, 403);
      }
      await env.db.run('DELETE FROM recommendations WHERE id = ?', [recId]);
      await env.db.run(
        "DELETE FROM likes WHERE target_type = 'recommendation' AND target_id = ?",
        [recId]
      );
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }

    if (method === 'POST' && action === 'like') {
      const row = await env.db.first<{ id: string }>(
        'SELECT id FROM recommendations WHERE id = ?',
        [recId]
      );
      if (!row) return jsonResponse({ error: '未找到该条推荐。' }, 404);
      const likeId = `recommendation_${recId}_${viewer.id}`;
      const hasLike = await env.db.first<{ id: string }>('SELECT id FROM likes WHERE id = ?', [
        likeId,
      ]);
      if (hasLike) {
        await env.db.run('DELETE FROM likes WHERE id = ?', [likeId]);
      } else {
        await env.db.run(
          'INSERT INTO likes (id, target_type, target_id, paragraph_index, user_id, created_at) VALUES (?, ?, ?, -1, ?, ?)',
          [likeId, 'recommendation', recId, viewer.id, Date.now()]
        );
      }
      const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
      return jsonResponse({ data });
    }
  }

  // ---------- Critique Rounds ----------
  if (method === 'POST' && pathname === '/api/rounds') {
    const body = await readJson<{ title?: unknown; themePrompt?: unknown; deadline?: unknown }>();
    const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
    const themePrompt =
      typeof body.themePrompt === 'string' ? body.themePrompt.trim().slice(0, 300) : '';
    const deadline =
      typeof body.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadline)
        ? body.deadline
        : formatTodayDate(30);

    const maxRow = await env.db.first<{ maxIssue: number | null }>(
      'SELECT MAX(issue_number) as maxIssue FROM rounds'
    );
    const nextIssue = (maxRow?.maxIssue ?? 0) + 1;
    const title = rawTitle || `第 ${nextIssue} 期自由互评`;

    await env.db.run(
      `INSERT INTO rounds (id, issue_number, title, theme_prompt, status, start_date, deadline, revealed_at, required_reviews_per_work, hero_image, creator_id, created_at)
       VALUES (?, ?, ?, ?, 'blind', ?, ?, NULL, 2, '', ?, ?)`,
      [makeId('round'), nextIssue, title, themePrompt, formatTodayDate(), deadline, viewer.id, Date.now()]
    );
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data }, 201);
  }

  const roundToggleMatch = pathname.match(/^\/api\/rounds\/([^/]+)\/toggle-reveal$/);
  if (method === 'POST' && roundToggleMatch) {
    const roundId = decodeURIComponent(roundToggleMatch[1]);
    const row = await env.db.first<{ id: string; status: string; creator_id: string }>(
      'SELECT id, status, creator_id FROM rounds WHERE id = ?',
      [roundId]
    );
    if (!row) return jsonResponse({ error: '未找到指定期次。' }, 404);
    if (row.creator_id !== viewer.id && !isAdmin) {
      return jsonResponse({ error: '仅本期发起人或小组管理员可切换揭晓状态。' }, 403);
    }

    const nextStatus = row.status === 'blind' ? 'revealed' : 'blind';
    const revealedAt = nextStatus === 'revealed' ? formatTodayDate() : null;
    await env.db.run('UPDATE rounds SET status = ?, revealed_at = ? WHERE id = ?', [
      nextStatus,
      revealedAt,
      roundId,
    ]);
    const data = await buildBootstrapPayload(env.db, viewer.id, aiAvailable);
    return jsonResponse({ data });
  }

  return jsonResponse({ error: '未找到对应的接口路径。' }, 404);
}
