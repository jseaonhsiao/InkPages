import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  Film,
  Heart,
  Loader2,
  Lock,
  Music,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ALL_RECOMMENDATION_CATEGORIES,
  LiteraryWork,
  Member,
  RecommendationCategory,
  WorkRecommendation,
} from '../types';

interface RecommendationsViewProps {
  recommendations: WorkRecommendation[];
  works: LiteraryWork[];
  currentMember: Member | null;
  onRequireAuth: () => void;
  onAddRecommendation: (payload: {
    category: RecommendationCategory;
    title: string;
    creator?: string;
    reason: string;
    workId?: string;
  }) => Promise<void>;
  onDeleteRecommendation: (id: string) => Promise<void>;
  onToggleLike: (id: string) => Promise<void>;
  onOpenWork: (workId: string) => void;
}

const CATEGORY_ICON: Record<RecommendationCategory, React.ReactNode> = {
  书籍: <BookOpen className="w-3.5 h-3.5" />,
  电影: <Film className="w-3.5 h-3.5" />,
  音乐: <Music className="w-3.5 h-3.5" />,
  其他: <Compass className="w-3.5 h-3.5" />,
};

const CREATOR_PLACEHOLDER: Record<RecommendationCategory, string> = {
  书籍: '作者 / 译者（选填，如：雷蒙德·卡佛）',
  电影: '导演 / 编剧（选填，如：杨德昌）',
  音乐: '音乐人 / 乐队（选填，如：坂本龙一）',
  其他: '创作者 / 来源（选填，如：展览、播客、画作）',
};

export function RecommendationsView({
  recommendations,
  works,
  currentMember,
  onRequireAuth,
  onAddRecommendation,
  onDeleteRecommendation,
  onToggleLike,
  onOpenWork,
}: RecommendationsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | RecommendationCategory>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'for-work' | 'general'>('all');
  const [composerOpen, setComposerOpen] = useState(false);

  const [category, setCategory] = useState<RecommendationCategory>('书籍');
  const [title, setTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [reason, setReason] = useState('');
  const [targetWorkId, setTargetWorkId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<RecommendationCategory, number> = {
      书籍: 0,
      电影: 0,
      音乐: 0,
      其他: 0,
    };
    recommendations.forEach((r) => {
      counts[r.category] = (counts[r.category] ?? 0) + 1;
    });
    return counts;
  }, [recommendations]);

  const filtered = useMemo(() => {
    return recommendations.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (scopeFilter === 'for-work' && !r.workId) return false;
      if (scopeFilter === 'general' && r.workId) return false;
      return true;
    });
  }, [recommendations, categoryFilter, scopeFilter]);

  const handleOpenComposer = () => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    setComposerOpen((v) => !v);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !reason.trim()) {
      setErrorMsg('请填写作品名称与推荐理由。');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onAddRecommendation({
        category,
        title: title.trim(),
        creator: creator.trim() || undefined,
        reason: reason.trim(),
        workId: targetWorkId || undefined,
      });
      setTitle('');
      setCreator('');
      setReason('');
      setTargetWorkId('');
      setComposerOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '提交推荐失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-6 md:px-10 py-12 md:py-16 space-y-10">
      {/* Fine-Press Editorial Masthead */}
      <header className="editorial-rule-double pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <p className="text-[11px] font-serif uppercase tracking-[0.22em] text-[#8A8377]">
            EX LIBRIS · 书影乐延伸札记
          </p>
          <h1 className="font-serif text-3xl md:text-[38px] font-medium tracking-[0.02em] text-[#181715] leading-[1.2]">
            作品推荐
          </h1>
          <p className="font-serif text-[14.5px] text-[#5E584F] leading-[1.9]">
            一本书、一部电影、一张唱片，或一场展览——读完某篇稿件时生发的联想，留在这里递给同行者。
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenComposer}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium tracking-wide hover:bg-[#1E4D3B] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          {composerOpen ? '收起推荐' : '分享一部作品'}
        </button>
      </header>

      {/* Collapsible Minimalist Recommendation Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-6 md:p-7 bg-[#FCFBF8] border border-[#E6E1D7] rounded-xs space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#EFECE5]">
            <h2 className="font-serif text-base font-medium text-[#181715]">
              留下一则延伸推荐
            </h2>
            <span className="text-[11px] text-[#857F75]">
              若定向致盲评期稿件作者，推荐人署名自动保持匿名
            </span>
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2 rounded-xs border border-[#9F3647]/35 bg-[#9F3647]/5 text-xs text-[#882839]">
              {errorMsg}
            </div>
          )}

          {/* Typographic Category Picker */}
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <span className="text-[#857F75]">门类</span>
            {ALL_RECOMMENDATION_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`inline-flex items-center gap-1.5 pb-1 border-b transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#181715] text-[#181715] font-medium'
                      : 'border-transparent text-[#746E64] hover:text-[#181715]'
                  }`}
                >
                  {CATEGORY_ICON[cat]}
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#6B655C] mb-1">作品名称 *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="如：《大教堂》、《一一》、《async》"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#6B655C] mb-1">创作者（选填）</label>
              <input
                type="text"
                maxLength={60}
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                placeholder={CREATOR_PLACEHOLDER[category]}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#6B655C] mb-1">推荐对象（选填）</label>
              <select
                value={targetWorkId}
                onChange={(e) => setTargetWorkId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B] cursor-pointer"
              >
                <option value="">分享给全小组</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    致《{w.title}》作者（{w.genre}）
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#6B655C] mb-1">推荐札记 *</label>
            <textarea
              rows={3}
              required
              maxLength={1200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="说说这部作品的哪一处气质、结构、声音或镜头打动了你……"
              className="w-full px-3.5 py-2.5 text-sm font-serif leading-relaxed bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-3 py-1.5 text-xs text-[#746E64] hover:text-[#181715] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium hover:bg-[#1E4D3B] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              发布推荐
            </button>
          </div>
        </form>
      )}

      {/* Pure Typographic Hairline Filter Strip */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6E1D7] pb-3.5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`pb-1 border-b transition-colors cursor-pointer whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'border-[#181715] text-[#181715] font-medium'
                : 'border-transparent text-[#7B746A] hover:text-[#181715]'
            }`}
          >
            全部
            <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-65">
              {recommendations.length}
            </span>
          </button>
          {ALL_RECOMMENDATION_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`pb-1 border-b transition-colors cursor-pointer whitespace-nowrap ${
                categoryFilter === cat
                  ? 'border-[#181715] text-[#181715] font-medium'
                  : 'border-transparent text-[#7B746A] hover:text-[#181715]'
              }`}
            >
              {cat}
              <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-65">
                {categoryCounts[cat]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs">
          {(
            [
              { id: 'all', label: '全部对象' },
              { id: 'for-work', label: '致单篇作者' },
              { id: 'general', label: '全组灵感' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={`transition-colors cursor-pointer whitespace-nowrap ${
                scopeFilter === tab.id
                  ? 'text-[#1E4D3B] font-medium'
                  : 'text-[#857F75] hover:text-[#181715]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Unboxed Fine-Press Two-Column Editorial Gallery */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center space-y-2">
          <p className="font-serif text-base text-[#5E584F]">当前分类下尚未收录推荐</p>
          <p className="text-xs text-[#8A8377]">
            点击右上角「分享一部作品」，留下一则书、影或音乐札记。
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-12">
          {filtered.map((rec) => (
            <article
              key={rec.id}
              className="pt-6 border-t border-[#E6E1D7] flex flex-col justify-between space-y-5"
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-xs text-[#8A8377]">
                  <span className="font-serif tracking-wider text-[#1E4D3B]">
                    〔{rec.category}〕
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">{rec.createdAt}</span>
                </div>

                <h2 className="mt-3 font-serif text-[22px] font-medium text-[#181715] leading-[1.35]">
                  {rec.title}
                </h2>
                {rec.creator && (
                  <p className="mt-1 text-xs text-[#746E64]">{rec.creator}</p>
                )}

                <p className="mt-4 font-serif text-[14.5px] leading-[1.95] text-[#3B3833] whitespace-pre-line">
                  {rec.reason}
                </p>

                {rec.workId && rec.workTitle && (
                  <button
                    type="button"
                    onClick={() => onOpenWork(rec.workId!)}
                    className="mt-4 inline-flex items-center gap-1 text-xs font-serif text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer"
                  >
                    <span>致《{rec.workTitle}》作者</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="pt-3.5 border-t border-[#EFECE5] flex items-center justify-between gap-3 text-xs text-[#746E64]">
                <div className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  {rec.isAnonymous && <Lock className="w-3 h-3 text-[#9B9488] shrink-0" />}
                  <span className="truncate font-serif text-[#4B463F]">
                    {rec.recommenderDisplayName}
                    {rec.isSelf && rec.isAnonymous ? '（我）' : ''}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentMember) {
                        onRequireAuth();
                        return;
                      }
                      void onToggleLike(rec.id);
                    }}
                    className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      rec.likedByMe ? 'text-[#9F3647]' : 'hover:text-[#9F3647]'
                    }`}
                    aria-label="赞同此推荐"
                  >
                    <Heart
                      className="w-3.5 h-3.5"
                      fill={rec.likedByMe ? 'currentColor' : 'none'}
                    />
                    <span className="font-mono tabular-nums">{rec.likesCount}</span>
                  </button>

                  {rec.isSelf && (
                    <button
                      type="button"
                      onClick={() => void onDeleteRecommendation(rec.id)}
                      className="text-[#9B9488] hover:text-[#9F3647] transition-colors cursor-pointer"
                      aria-label="删除我的推荐"
                      title="删除我的推荐"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
