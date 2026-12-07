export type Genre =
  | '短篇小说'
  | '散文随笔'
  | '现代诗'
  | '非虚构'
  | '剧本片段';

export type RoundStatus = 'blind' | 'revealed';

export type HighlightColor = 'amber' | 'sage' | 'rose';

export type NoteType = 'appreciation' | 'suggestion' | 'question';

export type ReaderTheme = 'paper' | 'ivory' | 'night';

export type ReaderFontSize = 'sm' | 'md' | 'lg';

export type AvatarPreset =
  | 'ink-green'
  | 'charcoal'
  | 'amber'
  | 'slate'
  | 'rose'
  | 'indigo';

export type CoverMotif =
  | 'rain'
  | 'waves'
  | 'hills'
  | 'lines'
  | 'moon'
  | 'arch'
  | 'leaf'
  | 'none';

export interface CoverDesign {
  mode: 'ai-plate' | 'title-only';
  paletteBg: string;
  paletteAccent: string;
  paletteInk: string;
  motif: CoverMotif;
  epigraph?: string;
}

export type RecommendationCategory = '书籍' | '电影' | '音乐' | '其他';

export interface Member {
  id: string;
  penName: string;
  avatarPreset: AvatarPreset;
  avatarUrl?: string;
  role: string;
  city: string;
  motto: string;
  bio: string;
  primaryGenre: Genre;
  primaryGenres: Genre[];
  joinedDate: string;
  isDemoAccount?: boolean;
}

export interface SourceFileMeta {
  name: string;
  format: 'word' | 'pdf' | 'text';
  sizeBytes: number;
  pageCount?: number;
  downloadUrl?: string;
}

export interface CritiqueRound {
  id: string;
  issueNumber: number;
  title: string;
  themePrompt: string;
  status: RoundStatus;
  startDate: string;
  deadline: string;
  revealedAt?: string;
  requiredReviewsPerWork: number;
  heroImage: string;
}

export interface AnnotationReply {
  id: string;
  authorId?: string;
  authorDisplayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  isWorkAuthor: boolean;
  content: string;
  createdAt: string;
}

export interface Highlight {
  id: string;
  workId: string;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  selectedText: string;
  color: HighlightColor;
  noteType?: NoteType;
  note?: string;
  authorId?: string;
  authorDisplayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  isWorkAuthor: boolean;
  createdAt: string;
  likedBy: string[];
  likedByMe: boolean;
  likesCount: number;
  replies: AnnotationReply[];
}

export interface CraftScores {
  language: number;   // 语言质感
  structure: number;  // 结构节奏
  emotion: number;    // 情感共鸣
  depth: number;      // 立意深度
}

export interface LiteraryCritiqueDimensions {
  language?: string;    // 语言与修辞
  structure?: string;   // 结构与节奏
  emotion?: string;     // 情感与共鸣
  thought?: string;     // 思想与立意
  suggestions?: string; // 修改商榷
}

export interface ReviewReply {
  id: string;
  authorId?: string;
  authorDisplayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  isWorkAuthor: boolean;
  content: string;
  createdAt: string;
}

export interface PeerReview {
  id: string;
  workId: string;
  reviewerId?: string;
  reviewerDisplayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  createdAt: string;
  overallComment: string;
  interviewQuestion?: string;
  dimensions?: LiteraryCritiqueDimensions;
  scores?: CraftScores | null;
  endorsedTags: string[];
  replies: ReviewReply[];
}

export interface WorkRecommendation {
  id: string;
  category: RecommendationCategory;
  title: string;
  creator?: string;
  reason: string;
  workId?: string;
  workTitle?: string;
  recommenderId?: string;
  recommenderDisplayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  createdAt: string;
  likedByMe: boolean;
  likesCount: number;
}

export interface LiteraryWork {
  id: string;
  roundId: string;
  anonymousCode: string;
  title: string;
  subtitle?: string;
  genre: Genre;
  authorId?: string; // Omitted server-side while round is blind (except revealed rounds)
  authorDisplayName: string;
  isAuthorAnonymous: boolean;
  isOwnWork: boolean;
  submittedAt: string;
  updatedAt?: string;
  coverImage?: string;
  coverCaption?: string;
  coverDesign?: CoverDesign;
  authorNote?: string;
  sourceFile?: SourceFileMeta;
  paragraphs: string[];
  tags: string[];
  likedBy: string[];
  likedByMe: boolean;
  likesCount: number;
  paragraphLikes: Record<number, { count: number; likedByMe: boolean }>;
}

export interface WorkshopBootstrapData {
  currentMember: Member | null;
  members: Member[];
  rounds: CritiqueRound[];
  works: LiteraryWork[];
  highlights: Highlight[];
  reviews: PeerReview[];
  recommendations: WorkRecommendation[];
  allTags: string[];
  aiAvailable: boolean;
}

export const ALL_GENRES: Genre[] = [
  '短篇小说',
  '散文随笔',
  '现代诗',
  '非虚构',
  '剧本片段',
];

export const ALL_RECOMMENDATION_CATEGORIES: RecommendationCategory[] = [
  '书籍',
  '电影',
  '音乐',
  '其他',
];

export const DEFAULT_QUALITY_TAGS: string[] = [
  '意象克制',
  '叙事张力',
  '城市记忆',
  '细节白描',
  '语言质感',
  '结尾余韵',
  '人物立体',
  '结构实验',
  '非虚构现场',
  '诗性留白',
];

export const AVATAR_PRESETS: Array<{
  id: AvatarPreset;
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}> = [
  {
    id: 'ink-green',
    label: '松烟墨绿',
    bgClass: 'bg-[#E9EFEA]',
    textClass: 'text-[#1E4D3B]',
    borderClass: 'border-[#CFDCD2]',
  },
  {
    id: 'charcoal',
    label: '宣纸玄墨',
    bgClass: 'bg-[#EEECE7]',
    textClass: 'text-[#2C2A26]',
    borderClass: 'border-[#DCD8CE]',
  },
  {
    id: 'amber',
    label: '秋香古铜',
    bgClass: 'bg-[#F3ECE2]',
    textClass: 'text-[#7A4E1D]',
    borderClass: 'border-[#E2D5C3]',
  },
  {
    id: 'slate',
    label: '远山石青',
    bgClass: 'bg-[#E9EEF1]',
    textClass: 'text-[#284255]',
    borderClass: 'border-[#CFD9E0]',
  },
  {
    id: 'rose',
    label: '朱砂绛红',
    bgClass: 'bg-[#F4EAEB]',
    textClass: 'text-[#822F3D]',
    borderClass: 'border-[#E3D0D2]',
  },
  {
    id: 'indigo',
    label: '暮夜黛蓝',
    bgClass: 'bg-[#EBEAF2]',
    textClass: 'text-[#393664]',
    borderClass: 'border-[#D5D3E4]',
  },
];
