import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Heart,
  Highlighter,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  Music,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  ALL_RECOMMENDATION_CATEGORIES,
  CraftScores,
  CritiqueRound,
  Highlight,
  HighlightColor,
  LiteraryCritiqueDimensions,
  LiteraryWork,
  Member,
  NoteType,
  PeerReview,
  ReaderFontSize,
  ReaderTheme,
  RecommendationCategory,
  WorkRecommendation,
} from '../types';
import { countChineseWords, estimateReadMinutes } from '../utils/anonymity';
import { formatFileSize } from '../utils/documentParser';
import { workshopApi } from '../utils/api';
import { WorkCover } from './WorkCover';

interface ReaderViewProps {
  work: LiteraryWork;
  round: CritiqueRound | undefined;
  currentMember: Member | null;
  allTags: string[];
  highlights: Highlight[];
  reviews: PeerReview[];
  recommendations: WorkRecommendation[];
  onBack: () => void;
  onRequireAuth: () => void;
  onEditOwnWork: (work: LiteraryWork) => void;
  onRegenerateCover: (workId: string) => Promise<void>;
  onToggleWorkLike: (workId: string) => Promise<void>;
  onToggleParagraphLike: (workId: string, paragraphIndex: number) => Promise<void>;
  onAddHighlight: (payload: {
    workId: string;
    paragraphIndex: number;
    startOffset: number;
    endOffset: number;
    selectedText: string;
    color: HighlightColor;
    noteType?: NoteType;
    note?: string;
  }) => Promise<void>;
  onDeleteHighlight: (highlightId: string) => Promise<void>;
  onToggleHighlightLike: (highlightId: string) => Promise<void>;
  onAddHighlightReply: (highlightId: string, content: string) => Promise<void>;
  onAddPeerReview: (payload: {
    workId: string;
    overallComment: string;
    interviewQuestion?: string;
    dimensions?: LiteraryCritiqueDimensions;
    scores?: CraftScores | null;
    endorsedTags: string[];
  }) => Promise<void>;
  onAddReviewReply: (reviewId: string, content: string) => Promise<void>;
  onAddRecommendation: (payload: {
    category: RecommendationCategory;
    title: string;
    creator?: string;
    reason: string;
    workId?: string;
  }) => Promise<void>;
  onToggleRecommendationLike: (id: string) => Promise<void>;
  onDeleteRecommendation: (id: string) => Promise<void>;
}

interface PendingSelection {
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  selectedText: string;
  rect: { top: number; left: number };
}

interface ResolvedHighlight extends Highlight {
  resolvedStart: number;
  resolvedEnd: number;
}

const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  appreciation: '赞赏共鸣',
  suggestion: '修改建议',
  question: '商榷探讨',
};

const COLOR_LABELS: Record<HighlightColor, string> = {
  amber: '金句',
  sage: '技法',
  rose: '商榷',
};

const LITERARY_DIMENSIONS: Array<{
  key: keyof LiteraryCritiqueDimensions;
  label: string;
  placeholder: string;
}> = [
  {
    key: 'language',
    label: '语言与修辞',
    placeholder: '句式节奏、意象密度、白描质感或克制程度……',
  },
  {
    key: 'structure',
    label: '结构与节奏',
    placeholder: '叙事视角、时间推进、留白转折与收尾力度……',
  },
  {
    key: 'emotion',
    label: '情感与共鸣',
    placeholder: '人物情绪真实感、克制与爆发的张力、读后余韵……',
  },
  {
    key: 'thought',
    label: '思想与立意',
    placeholder: '观察切角、现实或哲思维度、主题延展空间……',
  },
  {
    key: 'suggestions',
    label: '修改商榷',
    placeholder: '具体到某段衔接、人物动机或可以更精炼的表达……',
  },
];

function resolveHighlightRange(
  paragraph: string,
  hl: Highlight
): { start: number; end: number } | null {
  if (
    hl.startOffset >= 0 &&
    hl.endOffset <= paragraph.length &&
    paragraph.slice(hl.startOffset, hl.endOffset) === hl.selectedText
  ) {
    return { start: hl.startOffset, end: hl.endOffset };
  }
  const idx = paragraph.indexOf(hl.selectedText);
  if (idx !== -1) {
    return { start: idx, end: idx + hl.selectedText.length };
  }
  return null;
}

function getSelectionOffsetsInElement(
  container: HTMLElement,
  range: Range
): { start: number; end: number } | null {
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) {
    return null;
  }
  const preRange = document.createRange();
  preRange.selectNodeContents(container);
  preRange.setEnd(range.startContainer, range.startOffset);
  const start = preRange.toString().length;

  const fullRange = document.createRange();
  fullRange.selectNodeContents(container);
  fullRange.setEnd(range.endContainer, range.endOffset);
  const end = fullRange.toString().length;

  if (end <= start) return null;
  return { start, end };
}

export function ReaderView({
  work,
  round,
  currentMember,
  allTags,
  highlights,
  reviews,
  recommendations,
  onBack,
  onRequireAuth,
  onEditOwnWork,
  onRegenerateCover,
  onToggleWorkLike,
  onToggleParagraphLike,
  onAddHighlight,
  onDeleteHighlight,
  onToggleHighlightLike,
  onAddHighlightReply,
  onAddPeerReview,
  onAddReviewReply,
  onAddRecommendation,
  onToggleRecommendationLike,
  onDeleteRecommendation,
}: ReaderViewProps) {
  const [theme, setTheme] = useState<ReaderTheme>('paper');
  const [fontSize, setFontSize] = useState<ReaderFontSize>('md');
  const [immersiveMode, setImmersiveMode] = useState(false);
  const [showPeerHighlights, setShowPeerHighlights] = useState(true);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const [noteFilter, setNoteFilter] = useState<'all' | NoteType>('all');
  const [readProgress, setReadProgress] = useState(0);
  const [isRegeneratingCover, setIsRegeneratingCover] = useState(false);

  // Selection toolbar & margin note composer
  const [selectionPopup, setSelectionPopup] = useState<PendingSelection | null>(null);
  const [composerAnchor, setComposerAnchor] = useState<Omit<PendingSelection, 'rect'> | null>(null);
  const [composerColor, setComposerColor] = useState<HighlightColor>('amber');
  const [composerType, setComposerType] = useState<NoteType>('appreciation');
  const [composerNote, setComposerNote] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Reply state
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  // Paris Review style Literary Critique & Q&A state
  const [overallComment, setOverallComment] = useState('');
  const [interviewQuestion, setInterviewQuestion] = useState('');
  const [showQuestionInput, setShowQuestionInput] = useState(false);
  const [showDimensions, setShowDimensions] = useState(false);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [dimensions, setDimensions] = useState<LiteraryCritiqueDimensions>({});
  const [enableScoring, setEnableScoring] = useState(false);
  const [reviewScores, setReviewScores] = useState<CraftScores>({
    language: 4.5,
    structure: 4.5,
    emotion: 4.5,
    depth: 4.5,
  });
  const [reviewTags, setReviewTags] = useState<string[]>(work.tags.slice(0, 2));
  const [customTagDraft, setCustomTagDraft] = useState('');
  const [isSuggestingTags, setIsSuggestingTags] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSubmittedNotice, setReviewSubmittedNotice] = useState(false);
  const [reviewReplyOpenId, setReviewReplyOpenId] = useState<string | null>(null);
  const [reviewReplyDraft, setReviewReplyDraft] = useState('');
  const [isSubmittingReviewReply, setIsSubmittingReviewReply] = useState(false);

  // Optional Book/Film/Music Recommendation composer for this work's author
  const [showRecComposer, setShowRecComposer] = useState(false);
  const [recCategory, setRecCategory] = useState<RecommendationCategory>('书籍');
  const [recTitle, setRecTitle] = useState('');
  const [recCreator, setRecCreator] = useState('');
  const [recReason, setRecReason] = useState('');
  const [isSubmittingRec, setIsSubmittingRec] = useState(false);

  const paragraphRefs = useRef<Record<number, HTMLParagraphElement | null>>({});
  const noteCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const wordCount = useMemo(() => countChineseWords(work.paragraphs), [work.paragraphs]);
  const readMinutes = useMemo(() => estimateReadMinutes(work.paragraphs), [work.paragraphs]);
  const hasReviewedByMe = reviews.some((r) => r.isSelf);

  const selectableTags = useMemo(
    () => Array.from(new Set([...allTags, ...work.tags, ...reviewTags])),
    [allTags, work.tags, reviewTags]
  );

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setReadProgress(100);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-selection-toolbar="true"]')) return;
      setSelectionPopup(null);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  useEffect(() => {
    if (!immersiveMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImmersiveMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [immersiveMode]);

  const enterImmersiveMode = () => {
    setSelectionPopup(null);
    setComposerAnchor(null);
    setImmersiveMode(true);
  };

  const visibleHighlights = useMemo(() => {
    if (showPeerHighlights) return highlights;
    return highlights.filter((h) => h.isSelf);
  }, [highlights, showPeerHighlights]);

  const filteredMarginNotes = useMemo(() => {
    const sorted = [...visibleHighlights].sort((a, b) => {
      if (a.paragraphIndex !== b.paragraphIndex) return a.paragraphIndex - b.paragraphIndex;
      return a.startOffset - b.startOffset;
    });
    if (noteFilter === 'all') return sorted;
    return sorted.filter((h) => h.noteType === noteFilter);
  }, [visibleHighlights, noteFilter]);

  const guardAuth = (action: () => void) => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    action();
  };

  const handleParagraphMouseUp = (paragraphIndex: number) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const text = sel.toString().trim();
    if (text.length < 2) return;
    const container = paragraphRefs.current[paragraphIndex];
    if (!container) return;

    const range = sel.getRangeAt(0);
    const offsets = getSelectionOffsetsInElement(container, range);
    if (!offsets) return;

    const exactSlice = work.paragraphs[paragraphIndex].slice(offsets.start, offsets.end);
    if (!exactSlice.trim()) return;

    const rect = range.getBoundingClientRect();
    setSelectionPopup({
      paragraphIndex,
      startOffset: offsets.start,
      endOffset: offsets.end,
      selectedText: exactSlice,
      rect: {
        top: Math.max(68, rect.top - 54),
        left: Math.min(window.innerWidth - 180, Math.max(180, rect.left + rect.width / 2)),
      },
    });
  };

  const handleQuickHighlight = (color: HighlightColor) => {
    if (!selectionPopup) return;
    const snapshot = selectionPopup;
    window.getSelection()?.removeAllRanges();
    setSelectionPopup(null);
    guardAuth(() => {
      void onAddHighlight({
        workId: work.id,
        paragraphIndex: snapshot.paragraphIndex,
        startOffset: snapshot.startOffset,
        endOffset: snapshot.endOffset,
        selectedText: snapshot.selectedText,
        color,
        noteType: color === 'rose' ? 'suggestion' : 'appreciation',
        note: '',
      });
    });
  };

  const handleOpenComposer = () => {
    if (!selectionPopup) return;
    const snapshot = selectionPopup;
    window.getSelection()?.removeAllRanges();
    setSelectionPopup(null);
    guardAuth(() => {
      setComposerAnchor({
        paragraphIndex: snapshot.paragraphIndex,
        startOffset: snapshot.startOffset,
        endOffset: snapshot.endOffset,
        selectedText: snapshot.selectedText,
      });
      setComposerColor('amber');
      setComposerType('appreciation');
      setComposerNote('');
    });
  };

  const handleCopyExcerpt = () => {
    if (!selectionPopup) return;
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(`“${selectionPopup.selectedText}” ——《${work.title}》`)
        .catch(() => {});
    }
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 1800);
    window.getSelection()?.removeAllRanges();
    setSelectionPopup(null);
  };

  const handleSubmitAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerAnchor) return;
    await onAddHighlight({
      workId: work.id,
      paragraphIndex: composerAnchor.paragraphIndex,
      startOffset: composerAnchor.startOffset,
      endOffset: composerAnchor.endOffset,
      selectedText: composerAnchor.selectedText,
      color: composerColor,
      noteType: composerType,
      note: composerNote.trim(),
    });
    setComposerAnchor(null);
    setComposerNote('');
  };

  const handleFocusHighlight = (hl: Highlight) => {
    setActiveHighlightId(hl.id);
    const noteEl = noteCardRefs.current[hl.id];
    if (noteEl) {
      noteEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleJumpToParagraph = (hl: Highlight) => {
    setActiveHighlightId(hl.id);
    const paraEl = paragraphRefs.current[hl.paragraphIndex];
    if (paraEl) {
      paraEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSubmitReply = (highlightId: string) => {
    if (!replyDraft.trim()) return;
    guardAuth(() => {
      void onAddHighlightReply(highlightId, replyDraft.trim());
      setReplyDraft('');
      setReplyOpenId(null);
    });
  };

  const handleToggleReviewTag = (tag: string) => {
    setReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 6 ? [...prev, tag] : prev
    );
  };

  const handleAddCustomReviewTag = () => {
    const clean = customTagDraft.trim().slice(0, 12);
    if (!clean) return;
    if (!reviewTags.includes(clean) && reviewTags.length < 6) {
      setReviewTags((prev) => [...prev, clean]);
    }
    setCustomTagDraft('');
  };

  const handleAutoSuggestReviewTags = async () => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    setIsSuggestingTags(true);
    try {
      const combinedComment = [
        overallComment,
        ...Object.values(dimensions).filter(Boolean),
      ]
        .join('\n')
        .trim();
      const res = await workshopApi.suggestTags(
        work.title,
        work.paragraphs,
        combinedComment || undefined
      );
      setReviewTags((prev) => Array.from(new Set([...prev, ...res.tags])).slice(0, 6));
    } catch {
      // Keep current tags cleanly
    } finally {
      setIsSuggestingTags(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    const hasDimensionText = Object.values(dimensions).some((v) => v && v.trim());
    if (!overallComment.trim() && !interviewQuestion.trim() && !hasDimensionText) return;

    setIsSubmittingReview(true);
    try {
      await onAddPeerReview({
        workId: work.id,
        overallComment: overallComment.trim(),
        interviewQuestion: interviewQuestion.trim() || undefined,
        dimensions: hasDimensionText ? dimensions : undefined,
        scores: enableScoring ? reviewScores : null,
        endorsedTags: reviewTags,
      });
      setOverallComment('');
      setInterviewQuestion('');
      setShowQuestionInput(false);
      setShowDimensions(false);
      setShowTagPicker(false);
      setDimensions({});
      setEnableScoring(false);
      setReviewSubmittedNotice(true);
      setTimeout(() => setReviewSubmittedNotice(false), 3000);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleSubmitReviewReply = async (reviewId: string) => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    if (!reviewReplyDraft.trim()) return;
    setIsSubmittingReviewReply(true);
    try {
      await onAddReviewReply(reviewId, reviewReplyDraft.trim());
      setReviewReplyDraft('');
      setReviewReplyOpenId(null);
    } finally {
      setIsSubmittingReviewReply(false);
    }
  };

  const handleSubmitRecommendation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    if (!recTitle.trim() || !recReason.trim()) return;
    setIsSubmittingRec(true);
    try {
      await onAddRecommendation({
        category: recCategory,
        title: recTitle.trim(),
        creator: recCreator.trim() || undefined,
        reason: recReason.trim(),
        workId: work.id,
      });
      setRecTitle('');
      setRecCreator('');
      setRecReason('');
      setShowRecComposer(false);
    } finally {
      setIsSubmittingRec(false);
    }
  };

  const handleRegenCover = async () => {
    setIsRegeneratingCover(true);
    try {
      await onRegenerateCover(work.id);
    } finally {
      setIsRegeneratingCover(false);
    }
  };

  const renderHighlightedParagraph = (paragraph: string, pIndex: number) => {
    const resolved: ResolvedHighlight[] = visibleHighlights
      .filter((h) => h.paragraphIndex === pIndex)
      .map((h) => {
        const range = resolveHighlightRange(paragraph, h);
        if (!range) return null;
        return { ...h, resolvedStart: range.start, resolvedEnd: range.end };
      })
      .filter((item): item is ResolvedHighlight => item !== null)
      .sort((a, b) => a.resolvedStart - b.resolvedStart || b.resolvedEnd - a.resolvedEnd);

    if (resolved.length === 0) return paragraph;

    const boundaries = new Set<number>([0, paragraph.length]);
    resolved.forEach((h) => {
      boundaries.add(h.resolvedStart);
      boundaries.add(h.resolvedEnd);
    });
    const points = Array.from(boundaries).sort((a, b) => a - b);

    const nodes: React.ReactNode[] = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const start = points[i];
      const end = points[i + 1];
      if (start >= end) continue;
      const sliceText = paragraph.slice(start, end);
      const covering = resolved.filter(
        (h) => h.resolvedStart <= start && h.resolvedEnd >= end
      );

      if (covering.length === 0) {
        nodes.push(<React.Fragment key={`${pIndex}-${start}`}>{sliceText}</React.Fragment>);
      } else {
        const activeMatch = covering.find((h) => h.id === activeHighlightId);
        const primary = activeMatch ?? covering[0];
        const endingHere = covering.filter((h) => h.resolvedEnd === end && h.note && h.note.trim());

        nodes.push(
          <mark
            key={`${pIndex}-${start}-${primary.id}`}
            data-active={covering.some((h) => h.id === activeHighlightId) ? 'true' : 'false'}
            onClick={(e) => {
              e.stopPropagation();
              handleFocusHighlight(primary);
            }}
            className={`hl-${primary.color} cursor-pointer rounded-[2px] px-[1px] text-inherit bg-transparent`}
            title="点击查看划线批注"
          >
            {sliceText}
            {endingHere.length > 0 && (
              <sup
                className="ml-0.5 inline-flex items-center justify-center font-mono text-[10px] leading-none text-[#1E4D3B] dark:text-emerald-300 opacity-85 select-none"
                aria-label={`${endingHere.length} 条批注`}
              >
                [{endingHere.length}]
              </sup>
            )}
          </mark>
        );
      }
    }

    return nodes;
  };

  const themeClasses = {
    paper: {
      page: 'bg-[#F9F7F2] text-[#181715]',
      toolbar: 'bg-[#F9F7F2]/94 border-[#E6E1D7] text-[#181715]',
      muted: 'text-[#746E64]',
      border: 'border-[#E6E1D7]',
      card: 'bg-[#F4F1EA]/75 border-[#E6E1D7]',
      activeCard: 'bg-[#EDE9DF] border-[#1E4D3B]/45',
      input: 'bg-[#FCFBF8] border-[#DDD7CC] text-[#181715] placeholder:text-[#9A948A]',
      prose: 'text-[#201E1B]',
    },
    ivory: {
      page: 'bg-[#F5F1E8] text-[#26231E]',
      toolbar: 'bg-[#F5F1E8]/95 border-[#E3DCCE] text-[#26231E]',
      muted: 'text-[#6D665A]',
      border: 'border-[#E3DCCE]',
      card: 'bg-[#EFEAE0] border-[#E0D8C8]',
      activeCard: 'bg-[#E7E0D1] border-[#1E4D3B]/50',
      input: 'bg-[#FAF7F0] border-[#D7CEBC] text-[#26231E] placeholder:text-[#8F877A]',
      prose: 'text-[#2B2721]',
    },
    night: {
      page: 'reader-night bg-[#141413] text-[#E6E2DA]',
      toolbar: 'bg-[#141413]/95 border-[#292825] text-[#E6E2DA]',
      muted: 'text-[#9B968D]',
      border: 'border-[#292825]',
      card: 'bg-[#1B1A18] border-[#2C2A27]',
      activeCard: 'bg-[#23221F] border-emerald-400/50',
      input: 'bg-[#151413] border-[#33312D] text-[#E6E2DA] placeholder:text-[#726D65]',
      prose: 'text-[#DDD8CE] tracking-[0.015em]',
    },
  }[theme];

  const proseSizeClass = {
    sm: 'text-[16px] leading-[1.95]',
    md: 'text-[18px] leading-[2.05]',
    lg: 'text-[20px] leading-[2.1]',
  }[fontSize];

  const isPoetryOrScript = work.genre === '现代诗' || work.genre === '剧本片段';

  return (
    <div className={`min-h-screen transition-colors duration-300 ${themeClasses.page}`}>
      {/* Reading Depth Hairline */}
      <div className="fixed top-0 left-0 right-0 z-50 h-[2px] bg-transparent pointer-events-none">
        <div
          className={`h-full bg-[#1E4D3B] transition-[width,opacity] duration-150 ${
            immersiveMode ? 'opacity-55' : 'opacity-100'
          }`}
          style={{ width: `${readProgress}%` }}
        />
      </div>

      {/* Whisper-Quiet Floating Exit Control for Immersive Mode */}
      {immersiveMode && (
        <div className="fixed top-5 right-5 md:top-6 md:right-8 z-40">
          <button
            type="button"
            onClick={() => setImmersiveMode(false)}
            title="退出沉浸阅读（按 Esc）"
            aria-label="退出沉浸阅读模式"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs border text-xs font-serif backdrop-blur-sm opacity-45 hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-200 cursor-pointer whitespace-nowrap ${themeClasses.toolbar}`}
          >
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>退出沉浸</span>
          </button>
        </div>
      )}

      {/* Minimalist Reader Control Bar (Hidden in Immersive Mode) */}
      {!immersiveMode && (
        <div
          className={`sticky top-0 z-40 border-b backdrop-blur-sm transition-colors ${themeClasses.toolbar}`}
        >
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-[#1E4D3B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
              返回文稿列表
            </button>
            <span className={`hidden md:inline text-xs ${themeClasses.muted}`} aria-hidden="true">
              /
            </span>
            <span className={`hidden md:inline text-xs truncate ${themeClasses.muted}`}>
              第 {round?.issueNumber ?? '—'} 期 ·{' '}
              {round?.status === 'blind' ? '盲评匿名中' : '已揭晓作者与评议人'}
            </span>
          </div>

          <div className="flex items-center gap-3 md:gap-4 shrink-0">
            {/* Author-only self-edit trigger (strictly visible only to owner!) */}
            {work.isOwnWork && (
              <>
                <button
                  type="button"
                  onClick={() => onEditOwnWork(work)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  编辑作品
                </button>
                <span className={`h-3.5 w-[1px] ${theme === 'night' ? 'bg-[#33312D]' : 'bg-[#DDD9D0]'}`} />
              </>
            )}

            <button
              type="button"
              onClick={() => setShowPeerHighlights((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                showPeerHighlights ? 'text-[#1E4D3B]' : themeClasses.muted
              }`}
            >
              {showPeerHighlights ? (
                <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span className="hidden sm:inline">
                {showPeerHighlights ? '显示他人划线' : '纯净阅读'}
              </span>
            </button>

            <span className={`h-3.5 w-[1px] ${theme === 'night' ? 'bg-[#33312D]' : 'bg-[#DDD9D0]'}`} />

            <div className="flex items-center gap-1 text-xs" role="group" aria-label="字号设置">
              {(['sm', 'md', 'lg'] as ReaderFontSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSize(sz)}
                  className={`px-2 py-1 rounded text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    fontSize === sz
                      ? 'bg-[#1E4D3B] text-white font-medium'
                      : `${themeClasses.muted} hover:opacity-80`
                  }`}
                >
                  {sz === 'sm' ? '小' : sz === 'md' ? '中' : '大'}
                </button>
              ))}
            </div>

            <span className={`h-3.5 w-[1px] ${theme === 'night' ? 'bg-[#33312D]' : 'bg-[#DDD9D0]'}`} />

            <div className="flex items-center gap-1 text-xs" role="group" aria-label="阅读纸色">
              {(
                [
                  { id: 'paper', label: '纸白' },
                  { id: 'ivory', label: '素笺' },
                  { id: 'night', label: '暮夜' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  className={`px-2 py-1 rounded text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    theme === item.id
                      ? theme === 'night'
                        ? 'bg-[#E6E2DA] text-[#141413] font-medium'
                        : 'bg-[#1A1917] text-white font-medium'
                      : `${themeClasses.muted} hover:opacity-80`
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <span className={`h-3.5 w-[1px] ${theme === 'night' ? 'bg-[#33312D]' : 'bg-[#DDD9D0]'}`} />

            <button
              type="button"
              onClick={enterImmersiveMode}
              title="隐藏顶栏与侧栏，进入《巴黎评论》式纯净阅读"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs border text-xs font-serif transition-colors whitespace-nowrap shrink-0 cursor-pointer ${themeClasses.border} hover:border-[#1E4D3B] hover:text-[#1E4D3B]`}
            >
              <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden sm:inline">沉浸阅读</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Floating WeRead-style Text Selection Toolbar (Hidden in Immersive Mode) */}
      {!immersiveMode && selectionPopup && (
        <div
          data-selection-toolbar="true"
          style={{
            top: `${selectionPopup.rect.top}px`,
            left: `${selectionPopup.rect.left}px`,
            transform: 'translateX(-50%)',
          }}
          className="fixed z-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A1917] text-[#FAF8F4] shadow-lg border border-white/10"
        >
          <button
            type="button"
            onClick={() => handleQuickHighlight('amber')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#D9A036]" />
            金句划线
          </button>
          <button
            type="button"
            onClick={() => handleQuickHighlight('sage')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2E7D5E]" />
            技法
          </button>
          <button
            type="button"
            onClick={() => handleQuickHighlight('rose')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#B84A5E]" />
            商榷
          </button>
          <span className="h-3.5 w-[1px] bg-white/20 mx-0.5" />
          <button
            type="button"
            onClick={handleOpenComposer}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            写批注
          </button>
          <button
            type="button"
            onClick={handleCopyExcerpt}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            复制
          </button>
        </div>
      )}

      {copiedNotice && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2 rounded-sm bg-[#1A1917] text-[#FAF8F4] text-xs shadow-md flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          已复制选中摘录
        </div>
      )}

      {/* Reading Canvas: Asymmetric 2-Column in Normal Mode / Centered Paris Review Sheet in Immersive Mode */}
      <div
        className={
          immersiveMode
            ? 'max-w-[740px] mx-auto px-6 md:px-10 py-16 md:py-24'
            : 'max-w-[1280px] mx-auto px-5 md:px-8 py-10 lg:py-14'
        }
      >
        <div
          className={
            immersiveMode
              ? 'block'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-start'
          }
        >
          {/* Main Manuscript Column */}
          <article
            className={
              immersiveMode
                ? 'max-w-[650px] mx-auto w-full'
                : 'lg:col-span-8 max-w-[700px] mx-auto w-full'
            }
          >
            {/* Editorial Masthead */}
            {immersiveMode ? (
              <header className={`pb-10 mb-10 border-b ${themeClasses.border} text-center`}>
                <p
                  className={`text-[11px] font-serif uppercase tracking-[0.26em] ${themeClasses.muted}`}
                >
                  第 {round?.issueNumber ?? '—'} 期 · {work.genre}
                </p>

                <h1 className="mt-5 font-serif text-3xl md:text-[40px] font-medium tracking-[0.03em] leading-[1.3]">
                  {work.title}
                </h1>

                {work.subtitle && (
                  <p className={`mt-3.5 font-serif italic text-base leading-relaxed ${themeClasses.muted}`}>
                    {work.subtitle}
                  </p>
                )}

                <div
                  className={`mt-6 flex items-center justify-center gap-2.5 text-xs font-serif ${themeClasses.muted}`}
                >
                  <span>{work.authorDisplayName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{wordCount} 字</span>
                </div>
              </header>
            ) : (
              <header className={`pb-8 border-b ${themeClasses.border}`}>
                <div className={`flex flex-wrap items-center gap-2 text-xs ${themeClasses.muted}`}>
                  <span className="font-medium text-[#1E4D3B] dark:text-emerald-400">
                    {work.genre}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{wordCount} 字</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">约 {readMinutes} 分钟阅读</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{work.submittedAt}</span>
                  {work.updatedAt && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">修订于 {work.updatedAt}</span>
                    </>
                  )}
                </div>

                <h1 className="mt-4 font-serif text-3xl md:text-4xl font-semibold tracking-tight leading-[1.3]">
                  {work.title}
                </h1>

                {work.subtitle && (
                  <p className={`mt-3 font-serif text-base leading-relaxed ${themeClasses.muted}`}>
                    {work.subtitle}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm">
                    {work.isAuthorAnonymous ? (
                      <Lock className="w-3.5 h-3.5 text-[#6C6860]" strokeWidth={1.75} />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-[#1E4D3B]" strokeWidth={1.75} />
                    )}
                    <span className="font-medium">{work.authorDisplayName}</span>
                    {work.isOwnWork && work.isAuthorAnonymous && (
                      <span className={`text-xs ${themeClasses.muted}`}>
                        （你的作品，他人不可见署名）
                      </span>
                    )}
                  </div>

                  <div className={`flex items-center gap-2 text-xs ${themeClasses.muted}`}>
                    {work.tags.map((tag, idx) => (
                      <React.Fragment key={tag}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span>{tag}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {work.sourceFile && (
                  <div
                    className={`mt-5 px-4 py-2.5 rounded-sm border flex flex-wrap items-center justify-between gap-3 text-xs ${themeClasses.card}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#1E4D3B] shrink-0" />
                      <span className="truncate font-medium">
                        原稿附件：{work.sourceFile.name}
                      </span>
                      <span className={`font-mono tabular-nums shrink-0 ${themeClasses.muted}`}>
                        ({work.sourceFile.format === 'word'
                          ? 'Word'
                          : work.sourceFile.format === 'pdf'
                            ? 'PDF'
                            : '文本'}{' '}
                        · {formatFileSize(work.sourceFile.sizeBytes)}
                        {work.sourceFile.pageCount ? ` · ${work.sourceFile.pageCount} 页` : ''})
                      </span>
                    </div>
                    {work.sourceFile.downloadUrl && (
                      <a
                        href={work.sourceFile.downloadUrl}
                        download={work.sourceFile.name}
                        className="inline-flex items-center gap-1 text-[#1E4D3B] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        下载原稿
                      </a>
                    )}
                  </div>
                )}
              </header>
            )}

            {/* Editorial Cover (Hidden in Immersive Mode for Pure Print Typography) */}
            {!immersiveMode && (
              <figure className="my-8">
                <div className={`border rounded-sm overflow-hidden ${themeClasses.border}`}>
                  <WorkCover
                    title={work.title}
                    genre={work.genre}
                    issueNumber={round?.issueNumber}
                    coverImage={work.coverImage}
                    coverDesign={work.coverDesign}
                    aspectClass="aspect-[16/9]"
                  />
                </div>
                <figcaption className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className={`font-serif italic ${themeClasses.muted}`}>
                    {work.coverCaption ||
                      (work.coverDesign?.mode === 'ai-plate'
                        ? 'AI 根据正文意象自动生成书封'
                        : '纯文字题签书封')}
                  </span>
                  {work.isOwnWork && (
                    <button
                      type="button"
                      disabled={isRegeneratingCover}
                      onClick={() => void handleRegenCover()}
                      className="inline-flex items-center gap-1 text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${isRegeneratingCover ? 'animate-spin' : ''}`}
                      />
                      {isRegeneratingCover ? '正在重绘…' : 'AI 重绘封面'}
                    </button>
                  )}
                </figcaption>
              </figure>
            )}

            {/* Anonymous Author Note */}
            {!immersiveMode && work.authorNote && (
              <div className={`my-8 p-5 rounded-sm border ${themeClasses.card}`}>
                <p className={`text-xs font-medium mb-1.5 ${themeClasses.muted}`}>
                  {work.isAuthorAnonymous ? '作者附言（盲评匿名）' : '作者创作附言'}
                </p>
                <p className="text-sm leading-relaxed">{work.authorNote}</p>
              </div>
            )}

            {!immersiveMode && (
              <div className={`mb-7 flex items-center gap-2 text-xs ${themeClasses.muted}`}>
                <Highlighter className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>选中正文任意词句即可划线、写批注或摘录；点击已有划线可定位右侧批注。</span>
              </div>
            )}

            {/* Body Prose / Stanzas */}
            <div
              className={`font-serif ${proseSizeClass} ${themeClasses.prose} ${
                immersiveMode ? 'space-y-7 leading-[2.15]' : 'space-y-6'
              }`}
            >
              {work.paragraphs.map((para, pIndex) => {
                const pLikeInfo = work.paragraphLikes[pIndex] ?? { count: 0, likedByMe: false };
                return (
                  <div
                    key={pIndex}
                    className={immersiveMode ? 'relative' : 'group relative pr-10'}
                  >
                    <p
                      ref={(el) => {
                        paragraphRefs.current[pIndex] = el;
                      }}
                      onMouseUp={immersiveMode ? undefined : () => handleParagraphMouseUp(pIndex)}
                      className={
                        isPoetryOrScript
                          ? 'whitespace-pre-line'
                          : 'indent-[2em] text-justify'
                      }
                    >
                      {immersiveMode ? para : renderHighlightedParagraph(para, pIndex)}
                    </p>

                    {!immersiveMode && (
                      <button
                        type="button"
                        onClick={() =>
                          guardAuth(() => {
                            void onToggleParagraphLike(work.id, pIndex);
                          })
                        }
                        aria-label={`点赞第 ${pIndex + 1} 段`}
                        title="赞赏这一段"
                        className={`absolute right-0 top-1.5 inline-flex items-center gap-1 px-1.5 py-1 rounded text-xs font-sans transition-opacity cursor-pointer ${
                          pLikeInfo.likedByMe
                            ? 'opacity-100 text-[#9F3647]'
                            : pLikeInfo.count > 0
                              ? 'opacity-70 group-hover:opacity-100 text-[#8A857C]'
                              : 'opacity-0 group-hover:opacity-100 text-[#8A857C] hover:text-[#9F3647]'
                        }`}
                      >
                        <Heart
                          className="w-3.5 h-3.5"
                          strokeWidth={1.75}
                          fill={pLikeInfo.likedByMe ? 'currentColor' : 'none'}
                        />
                        {pLikeInfo.count > 0 && (
                          <span className="font-mono tabular-nums text-[11px]">
                            {pLikeInfo.count}
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* End of Text */}
            {immersiveMode ? (
              <footer className={`mt-20 pt-10 border-t ${themeClasses.border} text-center space-y-5`}>
                <p className={`text-xs font-serif tracking-[0.35em] ${themeClasses.muted}`}>
                  — 完 —
                </p>
                <button
                  type="button"
                  onClick={() => setImmersiveMode(false)}
                  className={`inline-flex items-center gap-1.5 text-xs font-serif hover:text-[#1E4D3B] hover:underline underline-offset-4 transition-colors cursor-pointer ${themeClasses.muted}`}
                >
                  <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  退出沉浸阅读 · 查看批注与评议
                </button>
              </footer>
            ) : (
              <>
                <div
                  className={`mt-14 pt-8 border-t ${themeClasses.border} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div className={`text-xs font-serif tracking-widest ${themeClasses.muted}`}>
                    全文完 · 共 {wordCount} 字
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      guardAuth(() => {
                        void onToggleWorkLike(work.id);
                      })
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-sm border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      work.likedByMe
                        ? 'border-[#9F3647] bg-[#9F3647]/10 text-[#9F3647]'
                        : `${themeClasses.border} hover:border-[#1E4D3B]`
                    }`}
                  >
                    <Heart
                      className="w-4 h-4"
                      strokeWidth={1.75}
                      fill={work.likedByMe ? 'currentColor' : 'none'}
                    />
                    <span>{work.likedByMe ? '已赞赏作品' : '赞赏这篇作品'}</span>
                    <span className="font-mono tabular-nums text-xs">{work.likesCount}</span>
                  </button>
                </div>

                {/* Streamlined Paris Review Style Literary Critique & Dialogue Section */}
                <section className={`mt-14 pt-8 border-t-2 border-double ${themeClasses.border}`}>
              {/* Quiet Single-Line Editorial Heading */}
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="font-serif text-lg font-medium tracking-wide">
                    文学评议与对谈
                  </h2>
                  <span className={`text-[11px] font-mono tabular-nums ${themeClasses.muted}`}>
                    {reviews.length} / {round?.requiredReviewsPerWork ?? 2}
                  </span>
                </div>
                <span className={`text-[11px] font-serif ${themeClasses.muted}`}>
                  {round?.status === 'blind' ? '盲评匿名 · 不设强制打分' : '已揭晓署名 · 自由对谈'}
                </span>
              </div>

              {/* Existing Reviews: Unboxed Hairline-Divided Literary Column */}
              {reviews.length === 0 ? (
                <p className={`py-5 border-y ${themeClasses.border} text-xs font-serif italic ${themeClasses.muted} mb-7`}>
                  尚无评议对谈——写下你的读感，或向作者留一个关于写作技艺的问题。
                </p>
              ) : (
                <div className={`divide-y ${themeClasses.border} border-y ${themeClasses.border} mb-8`}>
                  {reviews.map((rev, idx) => {
                    const scoreAvg = rev.scores
                      ? (
                          (rev.scores.language +
                            rev.scores.structure +
                            rev.scores.emotion +
                            rev.scores.depth) /
                          4
                        ).toFixed(1)
                      : null;
                    const entryNum = String(reviews.length - idx).padStart(2, '0');
                    const isReplying = reviewReplyOpenId === rev.id;

                    return (
                      <article key={rev.id} className="py-5 space-y-3">
                        {/* Single-Row Compact Header */}
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono tabular-nums text-[11px] text-[#1E4D3B] dark:text-emerald-400">
                              {entryNum}
                            </span>
                            <span className="font-serif font-medium">
                              {rev.reviewerDisplayName}
                              {rev.isSelf && rev.isAnonymous ? '（我）' : ''}
                            </span>
                            <span className={`font-mono text-[11px] tabular-nums ${themeClasses.muted}`}>
                              {rev.createdAt}
                            </span>
                          </div>

                          {rev.scores && scoreAvg && (
                            <span
                              title={`语言 ${rev.scores.language.toFixed(1)} · 结构 ${rev.scores.structure.toFixed(1)} · 情感 ${rev.scores.emotion.toFixed(1)} · 思想 ${rev.scores.depth.toFixed(1)}`}
                              className="font-mono tabular-nums text-[11px] text-[#1E4D3B] dark:text-emerald-400"
                            >
                              评分 {scoreAvg}
                            </span>
                          )}
                        </div>

                        {/* Concise Essay Commentary */}
                        {rev.overallComment && (
                          <p className="font-serif text-[15px] leading-[1.88] whitespace-pre-line">
                            {rev.overallComment}
                          </p>
                        )}

                        {/* Compact Inline Literary Dimensions (only if filled) */}
                        {rev.dimensions && Object.keys(rev.dimensions).length > 0 && (
                          <div className={`pt-1 space-y-1.5 text-[13.5px] font-serif leading-[1.78] ${themeClasses.muted}`}>
                            {LITERARY_DIMENSIONS.map(({ key, label }) => {
                              const val = rev.dimensions?.[key];
                              if (!val) return null;
                              const shortLabel = label.split('与')[0];
                              return (
                                <p key={key}>
                                  <span className="text-[11px] tracking-wider mr-1.5 opacity-80">
                                    〔{shortLabel}〕
                                  </span>
                                  <span className={themeClasses.prose}>{val}</span>
                                </p>
                              );
                            })}
                          </div>
                        )}

                        {/* Compact Paris Review Q&A Exchange */}
                        {(rev.interviewQuestion || rev.replies.length > 0) && (
                          <div className="pl-3.5 border-l border-[#D7D1C5] dark:border-[#36332E] space-y-2 pt-0.5">
                            {rev.interviewQuestion && (
                              <p className="font-serif italic text-[14px] leading-[1.75]">
                                <span className="not-italic text-[11px] font-medium tracking-wider text-[#1E4D3B] dark:text-emerald-400 mr-1.5">
                                  问：
                                </span>
                                “{rev.interviewQuestion}”
                              </p>
                            )}

                            {rev.replies.map((rep) => (
                              <p
                                key={rep.id}
                                className="font-serif text-[13.5px] leading-[1.75] whitespace-pre-line"
                              >
                                <span className="text-[11px] font-medium mr-1.5 opacity-75">
                                  {rep.isWorkAuthor ? '作者答' : rep.authorDisplayName}
                                  {rep.isSelf && rep.isAnonymous ? '（我）' : ''}：
                                </span>
                                {rep.content}
                              </p>
                            ))}
                          </div>
                        )}

                        {/* Whisper-Quiet Footer: Tags + Inline Reply */}
                        <div className={`flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] ${themeClasses.muted}`}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {rev.endorsedTags.map((tag, i) => (
                              <React.Fragment key={tag}>
                                {i > 0 && <span aria-hidden="true">·</span>}
                                <span>#{tag}</span>
                              </React.Fragment>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (!currentMember) {
                                onRequireAuth();
                                return;
                              }
                              setReviewReplyOpenId(isReplying ? null : rev.id);
                              setReviewReplyDraft('');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-serif text-[#1E4D3B] dark:text-emerald-400 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquare className="w-3 h-3" />
                            {work.isOwnWork ? '作者回应' : '回应'}
                          </button>
                        </div>

                        {/* Inline Compact Reply Input */}
                        {isReplying && (
                          <div className="pt-2 space-y-2">
                            <textarea
                              rows={2}
                              autoFocus
                              value={reviewReplyDraft}
                              onChange={(e) => setReviewReplyDraft(e.target.value)}
                              placeholder={
                                work.isOwnWork
                                  ? '以作者身份回应（盲评期内仍自动匿名）……'
                                  : '补充你的读法或追问……'
                              }
                              className={`w-full px-3 py-2 text-xs font-serif leading-relaxed rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setReviewReplyOpenId(null)}
                                className={`px-2 py-1 text-xs cursor-pointer ${themeClasses.muted}`}
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                disabled={isSubmittingReviewReply || !reviewReplyDraft.trim()}
                                onClick={() => void handleSubmitReviewReply(rev.id)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-xs bg-[#1E4D3B] text-white text-xs hover:bg-[#163B2D] disabled:opacity-50 cursor-pointer"
                              >
                                {isSubmittingReviewReply && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                发布
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Compact Single-Sheet Critique Composer (Extras collapsed behind inline toggles) */}
              <form onSubmit={handleReviewSubmit} className="space-y-3.5">
                <textarea
                  rows={3}
                  value={overallComment}
                  onChange={(e) => setOverallComment(e.target.value)}
                  placeholder={
                    hasReviewedByMe
                      ? '续写一则评议札记……'
                      : '写下这篇稿件给你的真实读感、打动你的细节，或一则简短书评……'
                  }
                  className={`w-full px-3.5 py-3 text-sm font-serif leading-[1.85] rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                />

                {/* Inline Optional Feature Toggles + Submit */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${themeClasses.muted}`}>
                    <button
                      type="button"
                      onClick={() => setShowQuestionInput((v) => !v)}
                      className={`hover:text-[#1E4D3B] transition-colors cursor-pointer ${
                        showQuestionInput || interviewQuestion.trim()
                          ? 'text-[#1E4D3B] dark:text-emerald-400 font-medium'
                          : ''
                      }`}
                    >
                      {showQuestionInput ? '− 致作者一问' : '+ 致作者一问'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDimensions((v) => !v)}
                      className={`hover:text-[#1E4D3B] transition-colors cursor-pointer ${
                        showDimensions || Object.values(dimensions).some((v) => v?.trim())
                          ? 'text-[#1E4D3B] dark:text-emerald-400 font-medium'
                          : ''
                      }`}
                    >
                      {showDimensions ? '− 文学分项' : '+ 文学分项'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTagPicker((v) => !v)}
                      className={`hover:text-[#1E4D3B] transition-colors cursor-pointer ${
                        showTagPicker
                          ? 'text-[#1E4D3B] dark:text-emerald-400 font-medium'
                          : ''
                      }`}
                    >
                      {showTagPicker
                        ? '− 特质标签'
                        : `+ 特质标签${reviewTags.length > 0 ? ` (${reviewTags.length})` : ''}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEnableScoring((v) => !v)}
                      className={`hover:text-[#1E4D3B] transition-colors cursor-pointer ${
                        enableScoring
                          ? 'text-[#1E4D3B] dark:text-emerald-400 font-medium'
                          : ''
                      }`}
                    >
                      {enableScoring ? '− 量化评分' : '+ 评分'}
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    {reviewSubmittedNotice && (
                      <span className="text-xs text-[#1E4D3B] dark:text-emerald-400 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        已同步
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={isSubmittingReview}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xs bg-[#181715] dark:bg-[#1E4D3B] text-[#F9F7F2] text-xs font-medium hover:bg-[#1E4D3B] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isSubmittingReview && <Loader2 className="w-3 h-3 animate-spin" />}
                      发布评议
                    </button>
                  </div>
                </div>

                {/* Expandable 1: Paris Review Question to Author */}
                {showQuestionInput && (
                  <div className={`pt-2 border-t ${themeClasses.border}`}>
                    <input
                      type="text"
                      maxLength={600}
                      value={interviewQuestion}
                      onChange={(e) => setInterviewQuestion(e.target.value)}
                      placeholder="致作者的创作一问（选填）：例如，结尾那处留白是初稿定好的还是删改时收住的？"
                      className={`w-full px-3 py-2 text-xs font-serif italic rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                    />
                  </div>
                )}

                {/* Expandable 2: Optional 5 Literary Dimensions */}
                {showDimensions && (
                  <div className={`pt-3 border-t ${themeClasses.border} grid grid-cols-1 sm:grid-cols-2 gap-3`}>
                    {LITERARY_DIMENSIONS.map(({ key, label, placeholder }) => (
                      <div key={key} className={key === 'suggestions' ? 'sm:col-span-2' : ''}>
                        <label className={`block text-[11px] mb-1 ${themeClasses.muted}`}>
                          {label}
                        </label>
                        <textarea
                          rows={2}
                          value={dimensions[key] ?? ''}
                          onChange={(e) =>
                            setDimensions((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder={placeholder}
                          className={`w-full px-2.5 py-1.5 text-xs leading-relaxed rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Expandable 3: Craft Tags + AI Auto-Extract */}
                {showTagPicker && (
                  <div className={`pt-3 border-t ${themeClasses.border} space-y-2.5`}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={themeClasses.muted}>创作特质标签（同步至反馈看板）</span>
                      <button
                        type="button"
                        disabled={isSuggestingTags}
                        onClick={() => void handleAutoSuggestReviewTags()}
                        className="inline-flex items-center gap-1 text-xs text-[#1E4D3B] dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isSuggestingTags ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wand2 className="w-3 h-3" />
                        )}
                        AI 提炼标签
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectableTags.map((tag) => {
                        const active = reviewTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleReviewTag(tag)}
                            className={`px-2 py-0.5 text-xs rounded-xs border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white'
                                : `${themeClasses.border} ${themeClasses.muted} hover:border-[#1E4D3B]/60`
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={12}
                        value={customTagDraft}
                        onChange={(e) => setCustomTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomReviewTag();
                          }
                        }}
                        placeholder="新增特质标签（回车添加）"
                        className={`flex-1 px-2.5 py-1 text-xs rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomReviewTag}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-xs border cursor-pointer ${themeClasses.border} hover:border-[#1E4D3B]`}
                      >
                        <Plus className="w-3 h-3" />
                        添加
                      </button>
                    </div>
                  </div>
                )}

                {/* Expandable 4: Optional Craft Scoring */}
                {enableScoring && (
                  <div className={`pt-3 border-t ${themeClasses.border} grid grid-cols-2 sm:grid-cols-4 gap-3`}>
                    {(
                      [
                        { key: 'language', label: '语言' },
                        { key: 'structure', label: '结构' },
                        { key: 'emotion', label: '情感' },
                        { key: 'depth', label: '立意' },
                      ] as const
                    ).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={themeClasses.muted}>{label}</span>
                          <span className="font-mono tabular-nums text-[#1E4D3B] dark:text-emerald-400">
                            {reviewScores[key].toFixed(1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="3.0"
                          max="5.0"
                          step="0.1"
                          value={reviewScores[key]}
                          onChange={(e) =>
                            setReviewScores((prev) => ({
                              ...prev,
                              [key]: parseFloat(e.target.value),
                            }))
                          }
                          className="w-full accent-[#1E4D3B] cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </form>
            </section>

            {/* Slim Hairline Recommendations Dedicated to This Author */}
            <section className={`mt-10 pt-7 border-t ${themeClasses.border} space-y-4`}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="font-serif text-base font-medium">给作者的延伸推荐</h3>
                  <span className={`text-[11px] ${themeClasses.muted}`}>
                    书 · 影 · 乐（选填）
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    guardAuth(() => {
                      setShowRecComposer((v) => !v);
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs text-[#1E4D3B] dark:text-emerald-400 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  {showRecComposer ? '收起' : '推荐一部作品'}
                </button>
              </div>

              {showRecComposer && (
                <form
                  onSubmit={handleSubmitRecommendation}
                  className={`p-4 rounded-xs border space-y-3 ${themeClasses.card}`}
                >
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {ALL_RECOMMENDATION_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setRecCategory(cat)}
                        className={`inline-flex items-center gap-1 pb-0.5 border-b cursor-pointer transition-colors ${
                          recCategory === cat
                            ? 'border-[#1E4D3B] text-[#1E4D3B] dark:text-emerald-400 font-medium'
                            : `border-transparent ${themeClasses.muted}`
                        }`}
                      >
                        {cat === '书籍' && <BookOpen className="w-3 h-3" />}
                        {cat === '电影' && <Film className="w-3 h-3" />}
                        {cat === '音乐' && <Music className="w-3 h-3" />}
                        {cat === '其他' && <Compass className="w-3 h-3" />}
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={recTitle}
                      onChange={(e) => setRecTitle(e.target.value)}
                      placeholder="作品名称 *（如：《大教堂》、《一一》）"
                      className={`px-3 py-1.5 text-xs rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                    />
                    <input
                      type="text"
                      maxLength={60}
                      value={recCreator}
                      onChange={(e) => setRecCreator(e.target.value)}
                      placeholder="作者 / 导演 / 音乐人（选填）"
                      className={`px-3 py-1.5 text-xs rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                    />
                  </div>

                  <textarea
                    rows={2}
                    required
                    maxLength={1200}
                    value={recReason}
                    onChange={(e) => setRecReason(e.target.value)}
                    placeholder="简短写一句推荐给作者的理由……"
                    className={`w-full px-3 py-1.5 text-xs font-serif leading-relaxed rounded-xs border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                  />

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRecComposer(false)}
                      className={`px-2 py-1 text-xs cursor-pointer ${themeClasses.muted}`}
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingRec}
                      className="inline-flex items-center gap-1 px-3.5 py-1 rounded-xs bg-[#1E4D3B] text-white text-xs hover:bg-[#163B2D] disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingRec && <Loader2 className="w-3 h-3 animate-spin" />}
                      送出推荐
                    </button>
                  </div>
                </form>
              )}

              {recommendations.length > 0 && (
                <div className={`divide-y ${themeClasses.border}`}>
                  {recommendations.map((rec) => (
                    <div key={rec.id} className="py-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[11px] text-[#1E4D3B] dark:text-emerald-400">
                            〔{rec.category}〕
                          </span>
                          <span className="font-serif text-sm font-medium">{rec.title}</span>
                          {rec.creator && (
                            <span className={`text-[11px] ${themeClasses.muted}`}>
                              · {rec.creator}
                            </span>
                          )}
                        </div>

                        <div className={`flex items-center gap-2.5 text-[11px] ${themeClasses.muted}`}>
                          <span>{rec.recommenderDisplayName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              guardAuth(() => {
                                void onToggleRecommendationLike(rec.id);
                              })
                            }
                            className={`inline-flex items-center gap-0.5 cursor-pointer ${
                              rec.likedByMe ? 'text-[#9F3647]' : 'hover:text-[#9F3647]'
                            }`}
                          >
                            <Heart
                              className="w-3 h-3"
                              fill={rec.likedByMe ? 'currentColor' : 'none'}
                            />
                            <span className="font-mono tabular-nums">{rec.likesCount}</span>
                          </button>
                          {rec.isSelf && (
                            <button
                              type="button"
                              onClick={() => void onDeleteRecommendation(rec.id)}
                              className="hover:text-[#9F3647] cursor-pointer"
                              aria-label="删除我的推荐"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className={`font-serif text-xs leading-[1.8] ${themeClasses.muted} whitespace-pre-line`}>
                        {rec.reason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
              </>
            )}
          </article>

          {/* Right Margin Notes & Annotations Rail (Hidden in Immersive Mode) */}
          {!immersiveMode && (
          <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
            <div className={`pb-3 border-b ${themeClasses.border} flex items-center justify-between gap-2`}>
              <div className="flex items-baseline gap-2">
                <h2 className="font-serif text-base font-semibold">划线与批注</h2>
                <span className={`text-xs font-mono tabular-nums ${themeClasses.muted}`}>
                  {visibleHighlights.length}
                </span>
              </div>

              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'appreciation', label: '赞赏' },
                    { id: 'suggestion', label: '建议' },
                    { id: 'question', label: '探讨' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setNoteFilter(tab.id)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      noteFilter === tab.id
                        ? 'bg-[#1E4D3B] text-white font-medium'
                        : `${themeClasses.muted} hover:opacity-80`
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Annotation Composer */}
            {composerAnchor && (
              <form
                onSubmit={handleSubmitAnnotation}
                className={`p-4 rounded-sm border ${themeClasses.activeCard} space-y-3`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1E4D3B] dark:text-emerald-400">
                    新增划线批注 · 第 {composerAnchor.paragraphIndex + 1} 段
                  </span>
                  <button
                    type="button"
                    onClick={() => setComposerAnchor(null)}
                    className={`${themeClasses.muted} hover:opacity-80 cursor-pointer`}
                  >
                    取消
                  </button>
                </div>

                <blockquote
                  className={`text-xs font-serif italic leading-relaxed px-3 py-2 rounded bg-black/5 ${themeClasses.muted}`}
                >
                  “{composerAnchor.selectedText}”
                </blockquote>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs">
                    {(['amber', 'sage', 'rose'] as HighlightColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setComposerColor(c)}
                        className={`px-2 py-1 rounded border text-xs cursor-pointer transition-colors ${
                          composerColor === c
                            ? 'border-[#1E4D3B] font-medium'
                            : `${themeClasses.border} ${themeClasses.muted}`
                        }`}
                      >
                        {COLOR_LABELS[c]}
                      </button>
                    ))}
                  </div>

                  <select
                    value={composerType}
                    onChange={(e) => setComposerType(e.target.value as NoteType)}
                    className={`text-xs px-2 py-1 rounded border cursor-pointer ${themeClasses.input}`}
                  >
                    <option value="appreciation">赞赏共鸣</option>
                    <option value="suggestion">修改建议</option>
                    <option value="question">商榷探讨</option>
                  </select>
                </div>

                <textarea
                  rows={3}
                  autoFocus
                  value={composerNote}
                  onChange={(e) => setComposerNote(e.target.value)}
                  placeholder="写下你对这一句的感受、读法或修改建议（留空则仅保留划线）"
                  className={`w-full px-3 py-2 text-xs rounded border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                />

                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] ${themeClasses.muted}`}>
                    {round?.status === 'blind' ? '盲评期间自动匿名' : '已实名显示'}
                  </span>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-sm bg-[#1E4D3B] text-white text-xs font-medium hover:bg-[#163B2D] cursor-pointer whitespace-nowrap"
                  >
                    保存批注
                  </button>
                </div>
              </form>
            )}

            {/* Margin Notes List */}
            {filteredMarginNotes.length === 0 ? (
              <div
                className={`p-5 rounded-sm border text-xs leading-relaxed ${themeClasses.card} ${themeClasses.muted}`}
              >
                {showPeerHighlights
                  ? '暂无符合筛选条件的划线批注。在左侧正文拖拽选中任意句子，即可添加划线与批注。'
                  : '当前处于纯净阅读模式，仅显示你自己的划线。'}
              </div>
            ) : (
              <div className="space-y-3 max-h-[calc(100vh-190px)] overflow-y-auto pr-1">
                {filteredMarginNotes.map((hl) => {
                  const isActive = activeHighlightId === hl.id;
                  return (
                    <div
                      key={hl.id}
                      ref={(el) => {
                        noteCardRefs.current[hl.id] = el;
                      }}
                      onClick={() => handleJumpToParagraph(hl)}
                      className={`p-4 rounded-sm border transition-colors cursor-pointer ${
                        isActive ? themeClasses.activeCard : themeClasses.card
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-serif text-xs leading-relaxed line-clamp-2 opacity-85">
                          “{hl.selectedText}”
                        </p>
                        <span
                          className={`font-mono text-[10px] shrink-0 tabular-nums ${themeClasses.muted}`}
                        >
                          P{hl.paragraphIndex + 1}
                        </span>
                      </div>

                      {hl.note && hl.note.trim() ? (
                        <p className="mt-2.5 text-[13px] leading-relaxed">{hl.note}</p>
                      ) : (
                        <p className={`mt-2 text-xs italic ${themeClasses.muted}`}>
                          仅作了{COLOR_LABELS[hl.color]}划线标记
                        </p>
                      )}

                      <div
                        className={`mt-3 pt-2.5 border-t border-black/5 flex items-center justify-between gap-2 text-[11px] ${themeClasses.muted}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className="font-medium text-inherit truncate">
                            {hl.authorDisplayName}
                            {hl.isSelf && hl.isAnonymous ? ' (我)' : ''}
                          </span>
                          {hl.noteType && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{NOTE_TYPE_LABELS[hl.noteType]}</span>
                            </>
                          )}
                        </div>

                        <div
                          className="flex items-center gap-2.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              guardAuth(() => {
                                void onToggleHighlightLike(hl.id);
                              })
                            }
                            className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              hl.likedByMe ? 'text-[#9F3647]' : 'hover:text-[#9F3647]'
                            }`}
                            aria-label="点赞这条批注"
                          >
                            <Heart
                              className="w-3 h-3"
                              fill={hl.likedByMe ? 'currentColor' : 'none'}
                            />
                            <span className="font-mono tabular-nums">{hl.likesCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setReplyOpenId(replyOpenId === hl.id ? null : hl.id);
                              setReplyDraft('');
                            }}
                            className="inline-flex items-center gap-1 hover:text-[#1E4D3B] cursor-pointer"
                            aria-label="回复批注"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span className="font-mono tabular-nums">{hl.replies.length}</span>
                          </button>

                          {hl.isSelf && (
                            <button
                              type="button"
                              onClick={() => void onDeleteHighlight(hl.id)}
                              className="hover:text-[#9F3647] cursor-pointer"
                              title="删除我的划线"
                              aria-label="删除我的划线"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {hl.replies.length > 0 && (
                        <div
                          className="mt-3 pt-2.5 border-t border-black/5 space-y-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {hl.replies.map((rep) => (
                            <div key={rep.id} className="text-xs leading-relaxed">
                              <span className="font-medium">{rep.authorDisplayName}：</span>
                              <span className="opacity-90">{rep.content}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {replyOpenId === hl.id && (
                        <div
                          className="mt-3 flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSubmitReply(hl.id);
                              }
                            }}
                            placeholder="补充一条讨论..."
                            className={`flex-1 px-2.5 py-1.5 text-xs rounded border focus:outline-none focus:border-[#1E4D3B] ${themeClasses.input}`}
                          />
                          <button
                            type="button"
                            onClick={() => handleSubmitReply(hl.id)}
                            className="p-1.5 rounded-sm bg-[#1E4D3B] text-white hover:bg-[#163B2D] cursor-pointer"
                            aria-label="发送回复"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
          )}
        </div>
      </div>
    </div>
  );
}
