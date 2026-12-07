import { GoogleGenAI, Type } from '@google/genai';
import {
  ALL_GENRES,
  DEFAULT_QUALITY_TAGS,
} from '../src/types.ts';
import type {
  CoverDesign,
  CoverMotif,
  Genre,
} from '../src/types.ts';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export interface AutoAnalyzeResult {
  title: string;
  genre: Genre;
  subtitle?: string;
  tags: string[];
  usedAi: boolean;
}

export function heuristicAnalyzeWork(
  paragraphs: string[],
  rawTitle?: string
): AutoAnalyzeResult {
  const joined = paragraphs.join('\n\n');
  const firstPara = (paragraphs[0] ?? '').trim();

  // Heuristic title extraction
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

  // Heuristic genre detection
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

  return {
    title: title || '无题手稿',
    genre,
    tags,
    usedAi: false,
  };
}

export async function analyzeWorkContent(
  paragraphs: string[],
  rawTitle?: string
): Promise<AutoAnalyzeResult> {
  const fallback = heuristicAnalyzeWork(paragraphs, rawTitle);
  const ai = getAiClient();
  if (!ai) return fallback;

  try {
    const sampleText = paragraphs.join('\n\n').slice(0, 3000);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `请分析下面这篇中文写作小组投稿，自动抓取或推断其作品标题、体裁、一句简短导读副题，以及 2-3 个精准的文学特质标签。\n\n已有参考标题：${rawTitle || '（未填写）'}\n\n正文节选：\n${sampleText}`,
      config: {
        systemInstruction: `你是资深华语文学期刊编辑。体裁必须从以下五项中严格选择其一：${ALL_GENRES.join('、')}。特质标签优先参考（也可创造更贴切的4字以内中文文学标签）：${DEFAULT_QUALITY_TAGS.join('、')}。若已有参考标题则保留或微调，不要凭空捏造不相关的标题。`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            genre: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<{
      title: string;
      genre: string;
      subtitle: string;
      tags: string[];
    }>;

    const validGenre = ALL_GENRES.includes(parsed.genre as Genre)
      ? (parsed.genre as Genre)
      : fallback.genre;
    const cleanTags = (parsed.tags ?? [])
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && t.length <= 10)
      .slice(0, 4);

    return {
      title: rawTitle?.trim() || parsed.title?.trim() || fallback.title,
      genre: validGenre,
      subtitle: parsed.subtitle?.trim() || undefined,
      tags: cleanTags.length > 0 ? cleanTags : fallback.tags,
      usedAi: true,
    };
  } catch {
    return fallback;
  }
}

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

export function buildTitleOnlyCover(): CoverDesign {
  return {
    mode: 'title-only',
    paletteBg: '#F1EEE7',
    paletteAccent: '#1E4D3B',
    paletteInk: '#1A1917',
    motif: 'none',
  };
}

/**
 * Generates an AI-curated minimalist editorial book cover specification using gemini-4-hydrogen.
 * Gracefully falls back to a clean typographic title-only book cover when AI is unavailable.
 */
export async function generateAiEditorialCover(
  title: string,
  genre: Genre,
  paragraphs: string[]
): Promise<{ coverDesign: CoverDesign; usedAi: boolean }> {
  const ai = getAiClient();
  if (!ai) {
    return { coverDesign: buildTitleOnlyCover(), usedAi: false };
  }

  try {
    const excerpt = paragraphs.join('\n').slice(0, 2200);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `请为以下文学作品设计一套极简书刊封面视觉方案（参考小鸟文学、ONE、企鹅布面书封风格）。\n标题：${title}\n体裁：${genre}\n正文节选：\n${excerpt}`,
      config: {
        systemInstruction: `你是极简主义书籍装帧设计师。请返回 JSON：
- paletteBg: 低饱和度纸面底色十六进制（如 #ECE9E1、#E7ECE9、#EAEAEF、#F0EAE2、#E8ECEF，必须为浅色纸面以确保深墨文字高对比度）
- paletteAccent: 克制沉静的印章/线条主色十六进制（如 #1E4D3B、#2B4659、#7A4E1D、#7E3440、#3E4554）
- motif: 只能从以下选一：${VALID_MOTIFS.join(', ')}（rain 雨滴窗影 / waves 水面波纹 / hills 远山轮廓 / lines 建筑几何线 / moon 夜空微月 / arch 拱门走廊 / leaf 枝叶剪影 / none 纯留白）
- epigraph: 从正文提炼或改写一句不超过 26 字的极简书封题记`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            paletteBg: { type: Type.STRING },
            paletteAccent: { type: Type.STRING },
            motif: { type: Type.STRING },
            epigraph: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<{
      paletteBg: string;
      paletteAccent: string;
      motif: string;
      epigraph: string;
    }>;

    const getLuminance = (hex: string): number => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    const rawBg = SAFE_HEX.test(parsed.paletteBg ?? '') ? parsed.paletteBg! : '#ECE9E1';
    const paletteBg = getLuminance(rawBg) >= 0.78 ? rawBg : '#ECE9E1';
    const rawAccent = SAFE_HEX.test(parsed.paletteAccent ?? '')
      ? parsed.paletteAccent!
      : '#1E4D3B';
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
  } catch {
    return { coverDesign: buildTitleOnlyCover(), usedAi: false };
  }
}

export async function suggestCraftTags(
  title: string,
  paragraphs: string[],
  commentText?: string
): Promise<{ tags: string[]; usedAi: boolean }> {
  const ai = getAiClient();
  if (!ai) {
    const fallback = heuristicAnalyzeWork(paragraphs, title);
    return { tags: fallback.tags, usedAi: false };
  }

  try {
    const excerpt = paragraphs.join('\n').slice(0, 2200);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `请根据作品与评议内容，提炼 3 个精炼的中文文学特质标签（每个 2-6 字，如“冷峻白描”“意象克制”“心理暗流”“节奏留白”）。\n标题：${title}\n正文：${excerpt}\n评议内容：${commentText || '（暂无）'}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as { tags?: string[] };
    const clean = (parsed.tags ?? [])
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && t.length <= 10)
      .slice(0, 4);

    if (clean.length > 0) {
      return { tags: clean, usedAi: true };
    }
  } catch {
    // Fall through to heuristic tags
  }

  return { tags: heuristicAnalyzeWork(paragraphs, title).tags, usedAi: false };
}
