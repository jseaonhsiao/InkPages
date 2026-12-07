import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FileUp,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  ALL_GENRES,
  CritiqueRound,
  Genre,
  LiteraryWork,
  SourceFileMeta,
} from '../types';
import { formatFileSize, parseUploadedManuscript } from '../utils/documentParser';
import { workshopApi } from '../utils/api';

interface SubmitWorkModalProps {
  isOpen: boolean;
  editingWork?: LiteraryWork | null;
  rounds: CritiqueRound[];
  allTags: string[];
  currentMemberName: string;
  onClose: () => void;
  onSubmitNew: (payload: {
    roundId: string;
    title?: string;
    subtitle?: string;
    genre?: Genre;
    authorNote?: string;
    sourceFile?: SourceFileMeta;
    paragraphs: string[];
    tags: string[];
    autoCover: boolean;
  }) => Promise<void>;
  onSaveEdit: (
    workId: string,
    payload: {
      title: string;
      subtitle?: string;
      genre: Genre;
      authorNote?: string;
      paragraphs: string[];
      tags: string[];
      clearCoverToTitleOnly?: boolean;
    }
  ) => Promise<void>;
  onRegenerateCover?: (workId: string) => Promise<void>;
}

type SubmitMode = 'file' | 'editor';

export function SubmitWorkModal({
  isOpen,
  editingWork,
  rounds,
  allTags,
  currentMemberName,
  onClose,
  onSubmitNew,
  onSaveEdit,
  onRegenerateCover,
}: SubmitWorkModalProps) {
  const isEditMode = Boolean(editingWork);
  const defaultRound = rounds.find((r) => r.status === 'blind') ?? rounds[0];

  const [mode, setMode] = useState<SubmitMode>('file');
  const [roundId, setRoundId] = useState(defaultRound?.id ?? 'round-14');
  const [genre, setGenre] = useState<Genre | ''>('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [authorNote, setAuthorNote] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [autoCover, setAutoCover] = useState(true);
  const [showOptionalFields, setShowOptionalFields] = useState(false);

  const [sourceFile, setSourceFile] = useState<SourceFileMeta | undefined>(undefined);
  const [isParsing, setIsParsing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseWarning, setParseWarning] = useState<string | null>(null);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setParseError(null);
    setParseWarning(null);
    setAutoNotice(null);
    setCustomTagInput('');

    if (editingWork) {
      setMode('editor');
      setRoundId(editingWork.roundId);
      setTitle(editingWork.title);
      setSubtitle(editingWork.subtitle ?? '');
      setGenre(editingWork.genre);
      setAuthorNote(editingWork.authorNote ?? '');
      setBodyText(editingWork.paragraphs.join('\n\n'));
      setSelectedTags(editingWork.tags);
      setSourceFile(editingWork.sourceFile);
      setShowOptionalFields(true);
    } else {
      setMode('file');
      setRoundId(defaultRound?.id ?? 'round-14');
      setTitle('');
      setSubtitle('');
      setGenre('');
      setAuthorNote('');
      setBodyText('');
      setSelectedTags([]);
      setSourceFile(undefined);
      setAutoCover(true);
      setShowOptionalFields(false);
    }
  }, [isOpen, editingWork, defaultRound?.id]);

  if (!isOpen) return null;

  const selectedRound = rounds.find((r) => r.id === roundId);
  const rawParagraphs = bodyText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const charCount = bodyText.replace(/\s+/g, '').length;

  const availableTags = Array.from(new Set([...allTags, ...selectedTags]));

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 6 ? [...prev, tag] : prev
    );
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim().slice(0, 12);
    if (!clean) return;
    if (!selectedTags.includes(clean) && selectedTags.length < 6) {
      setSelectedTags((prev) => [...prev, clean]);
    }
    setCustomTagInput('');
  };

  const runAutoExtract = async (paras: string[], fallbackTitle?: string) => {
    if (paras.length === 0) return;
    setIsAnalyzing(true);
    try {
      const analyzed = await workshopApi.analyzeWork(paras, fallbackTitle || undefined);
      setTitle((prev) => prev.trim() || analyzed.title);
      setGenre((prev) => prev || analyzed.genre);
      if (analyzed.subtitle) {
        setSubtitle((prev) => prev.trim() || analyzed.subtitle || '');
      }
      if (analyzed.tags.length > 0) {
        setSelectedTags((prev) => (prev.length > 0 ? prev : analyzed.tags));
      }
      setAutoNotice(
        analyzed.usedAi
          ? `已自动抓取标题「${analyzed.title}」、体裁（${analyzed.genre}）与特质标签，可直接提交。`
          : `已自动提取标题「${analyzed.title}」与初始体裁（${analyzed.genre}），可直接提交。`
      );
    } catch {
      // Keep parsed content silently usable
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    setParseWarning(null);
    setAutoNotice(null);
    try {
      const parsed = await parseUploadedManuscript(file);
      setSourceFile(parsed.sourceFile);
      if (parsed.suggestedTitle) {
        setTitle(parsed.suggestedTitle);
      }
      if (parsed.bodyText) {
        setBodyText(parsed.bodyText);
      }
      if (parsed.warning) {
        setParseWarning(parsed.warning);
      }
      if (parsed.paragraphs.length > 0) {
        void runAutoExtract(parsed.paragraphs, parsed.suggestedTitle);
      }
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : '文档解析失败，请确认文件未加密或未损坏。'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFileSelected(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const handleClearFile = () => {
    if (sourceFile?.downloadUrl) {
      URL.revokeObjectURL(sourceFile.downloadUrl);
    }
    setSourceFile(undefined);
    setParseWarning(null);
    setParseError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawParagraphs.length === 0) return;

    setIsSubmitting(true);
    setParseError(null);
    try {
      if (editingWork) {
        await onSaveEdit(editingWork.id, {
          title: title.trim() || editingWork.title,
          subtitle: subtitle.trim() || undefined,
          genre: (genre || editingWork.genre) as Genre,
          authorNote: authorNote.trim() || undefined,
          paragraphs: rawParagraphs,
          tags: selectedTags,
        });
      } else {
        await onSubmitNew({
          roundId,
          title: title.trim() || undefined,
          subtitle: subtitle.trim() || undefined,
          genre: genre ? (genre as Genre) : undefined,
          authorNote: authorNote.trim() || undefined,
          sourceFile,
          paragraphs: rawParagraphs,
          tags: selectedTags,
          autoCover,
        });
      }
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : '提交失败，请稍后重试。');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegenCoverClick = async () => {
    if (!editingWork || !onRegenerateCover) return;
    setIsRegenerating(true);
    setParseError(null);
    try {
      await onRegenerateCover(editingWork.id);
      setAutoNotice('已根据当前作品内容重新生成极简书封。');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : '重绘封面失败，已保持当前封面。');
    } finally {
      setIsRegenerating(false);
    }
  };

  const formatLabel = (fmt: SourceFileMeta['format']) => {
    if (fmt === 'word') return 'Word 文档';
    if (fmt === 'pdf') return 'PDF 文档';
    return '纯文本文稿';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141311]/55 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-modal-title"
    >
      <div className="bg-[#FAF8F4] border border-[#E3DED4] rounded-sm w-full max-w-2xl my-8 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5E0D6] flex items-center justify-between gap-4 bg-white">
          <div>
            <h2 id="submit-modal-title" className="font-serif text-xl font-semibold text-[#1A1917]">
              {isEditMode ? '修改我的作品' : '提交作品至互评池'}
            </h2>
            <p className="mt-1 text-xs text-[#6C6860] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#1E4D3B]" />
              <span>
                作者：{currentMemberName} ·{' '}
                {selectedRound?.status === 'blind'
                  ? '盲评期内仅你本人可见编辑入口，他人始终匿名浏览'
                  : '该期次已公开署名'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="p-2 text-[#6C6860] hover:text-[#1A1917] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {!isEditMode && (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="inline-flex p-1 bg-[#EFECE5] rounded-sm text-xs">
                <button
                  type="button"
                  onClick={() => setMode('file')}
                  className={`px-3.5 py-1.5 rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'file'
                      ? 'bg-white text-[#1A1917] font-medium shadow-2xs'
                      : 'text-[#646058] hover:text-[#1A1917]'
                  }`}
                >
                  上传 Word / PDF 文稿
                </button>
                <button
                  type="button"
                  onClick={() => setMode('editor')}
                  className={`px-3.5 py-1.5 rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'editor'
                      ? 'bg-white text-[#1A1917] font-medium shadow-2xs'
                      : 'text-[#646058] hover:text-[#1A1917]'
                  }`}
                >
                  粘贴或在线撰写
                </button>
              </div>
              <span className="text-[11px] text-[#7D7870]">
                上传或粘贴正文即可直接提交，其余字段自动抓取
              </span>
            </div>
          )}

          {/* Word / PDF Dropzone */}
          {!isEditMode && mode === 'file' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx,.doc,.pdf,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                onChange={handleInputChange}
                className="hidden"
              />

              {!sourceFile ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`p-7 rounded-sm border border-dashed transition-colors cursor-pointer text-center ${
                    isDragOver
                      ? 'border-[#1E4D3B] bg-[#1E4D3B]/5'
                      : 'border-[#CFC9BC] bg-white hover:border-[#1E4D3B]/70'
                  }`}
                >
                  {isParsing ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <Loader2 className="w-6 h-6 text-[#1E4D3B] animate-spin" />
                      <p className="text-sm font-medium text-[#1A1917]">正在解析文稿段落……</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <FileUp className="w-6 h-6 text-[#1E4D3B]" strokeWidth={1.6} />
                      <p className="text-sm font-medium text-[#1A1917]">
                        点击选择或拖拽 Word / PDF 文件，自动抓取全部信息
                      </p>
                      <p className="text-xs text-[#7D7870]">
                        支持 .docx / .doc / .pdf / .txt · 无需手填其他栏目，提交即自动生成封面
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-sm border border-[#1E4D3B]/35 bg-white flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-sm bg-[#F2EFE8] flex items-center justify-center text-[#1E4D3B] shrink-0">
                      <FileText className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1A1917] truncate">
                        {sourceFile.name}
                      </p>
                      <p className="text-xs text-[#6C6860] font-mono tabular-nums mt-0.5">
                        {formatLabel(sourceFile.format)} · {formatFileSize(sourceFile.sizeBytes)}
                        {sourceFile.pageCount ? ` · ${sourceFile.pageCount} 页` : ''} · 已抓取{' '}
                        {rawParagraphs.length} 段
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 text-xs text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                    >
                      更换
                    </button>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      aria-label="移除文件"
                      className="p-1.5 text-[#7D7870] hover:text-[#9F3647] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {parseError && (
            <div className="p-3 rounded-sm border border-[#9F3647]/35 bg-[#9F3647]/5 text-xs text-[#882839] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {parseWarning && (
            <div className="p-3 rounded-sm border border-[#B88435]/40 bg-[#B88435]/8 text-xs text-[#7D571E] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseWarning}</span>
            </div>
          )}

          {(isAnalyzing || autoNotice) && (
            <div className="px-3.5 py-2.5 rounded-sm border border-[#1E4D3B]/25 bg-[#1E4D3B]/5 text-xs text-[#1E4D3B] flex items-center gap-2">
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>正在根据正文自动抓取标题、体裁与特质标签……</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{autoNotice}</span>
                </>
              )}
            </div>
          )}

          {/* Main Text Body (Only required content!) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-medium text-[#4B4842]">
                {sourceFile ? '已抓取正文预览（可直接提交或微调）' : '正文内容 *（段落间空一行）'}
              </label>
              <div className="flex items-center gap-3">
                {rawParagraphs.length > 0 && !isEditMode && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => void runAutoExtract(rawParagraphs, title || undefined)}
                    className="inline-flex items-center gap-1 text-xs text-[#1E4D3B] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Wand2 className="w-3 h-3" />
                    自动抓取信息
                  </button>
                )}
                <span className="text-xs font-mono tabular-nums text-[#7D7870]">
                  {charCount} 字 · {rawParagraphs.length} 段
                </span>
              </div>
            </div>
            <textarea
              required
              rows={8}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="在此粘贴或输入正文（或上方拖入 Word / PDF 文件），其余栏目留空时系统将自动识别抓取……"
              className="w-full px-4 py-3 text-sm font-serif leading-relaxed bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
            />
          </div>

          {/* Title & Genre quick preview row (both optional on new submit — auto-filled if blank!) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#5C5851] mb-1">
                作品标题（留空则自动从正文或文件名抓取）
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="自动抓取或自行填写"
                className="w-full px-3 py-2 text-sm font-serif bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5C5851] mb-1">
                体裁（不选则自动识别）
              </label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value as Genre | '')}
                className="w-full px-2.5 py-2 text-sm bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
              >
                <option value="">自动识别体裁</option>
                {ALL_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Collapsible Optional Fields */}
          <div className="border border-[#E5E0D6] rounded-sm bg-white">
            <button
              type="button"
              onClick={() => setShowOptionalFields((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-[#4B4842] hover:text-[#1A1917] cursor-pointer"
            >
              <span>
                更多选填项：期次、副题、匿名附言、特质标签与封面设置
                {selectedTags.length > 0 ? `（已选 ${selectedTags.length} 个标签）` : ''}
              </span>
              {showOptionalFields ? (
                <ChevronUp className="w-4 h-4 text-[#7D7870]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#7D7870]" />
              )}
            </button>

            {showOptionalFields && (
              <div className="px-4 pb-4 pt-2 border-t border-[#EFECE6] space-y-4">
                {!isEditMode && (
                  <div>
                    <label className="block text-xs text-[#5C5851] mb-1">投稿期次</label>
                    <select
                      value={roundId}
                      onChange={(e) => setRoundId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                    >
                      {rounds.map((r) => (
                        <option key={r.id} value={r.id}>
                          第 {r.issueNumber} 期 · {r.title}（
                          {r.status === 'blind' ? '盲评进行中' : '已揭晓'}）
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[#5C5851] mb-1">副标题或题记（选填）</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="一句简短引语，可留空"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#5C5851] mb-1">
                    希望小组重点关注的方面（匿名附言，选填）
                  </label>
                  <textarea
                    rows={2}
                    value={authorNote}
                    onChange={(e) => setAuthorNote(e.target.value)}
                    placeholder="可留空；若填写，盲评期内同样保持匿名"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                  />
                </div>

                {/* Quality Tags with Custom Add */}
                <div className="space-y-2">
                  <label className="block text-xs text-[#5C5851]">
                    创作特质标签（选填，留空将自动抓取；支持自由新增）
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableTags.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`px-2.5 py-1 text-xs rounded-xs border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white'
                              : 'bg-[#FAF8F4] border-[#E0DBD0] text-[#5C5851] hover:border-[#1E4D3B]/60'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={12}
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomTag();
                        }
                      }}
                      placeholder="输入自定义标签（如：冷峻白描）按回车添加"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-[#FAF8F4] border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTag}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-sm border border-[#DDD8CE] text-[#3F3C37] hover:border-[#1E4D3B] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      添加标签
                    </button>
                  </div>
                </div>

                {/* Cover controls */}
                {!isEditMode ? (
                  <label className="flex items-center gap-2 text-xs text-[#4B4842] cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={autoCover}
                      onChange={(e) => setAutoCover(e.target.checked)}
                      className="accent-[#1E4D3B]"
                    />
                    <span>提交时由 AI 根据作品内容自动生成极简书封（若无法生成则自动以题目呈献）</span>
                  </label>
                ) : (
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#6C6860]">封面装帧</span>
                    <button
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => void handleRegenCoverClick()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-sm border border-[#1E4D3B] text-[#1E4D3B] hover:bg-[#1E4D3B] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                      {isRegenerating ? '正在生成新书封…' : 'AI 重新生成封面'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="pt-3 border-t border-[#E5E0D6] flex items-center justify-between gap-3">
            <span className="text-xs text-[#7D7870]">
              {isEditMode
                ? '修改后实时同步至云端'
                : sourceFile
                  ? `已附带 ${formatLabel(sourceFile.format)}`
                  : '支持零附填直接匿名提交'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#5C5851] hover:text-[#1A1917] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isParsing || isSubmitting || rawParagraphs.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium rounded-sm bg-[#1E4D3B] text-white hover:bg-[#163B2D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isEditMode ? '保存修改' : '匿名提交至小组'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
