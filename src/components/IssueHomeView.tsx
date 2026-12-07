import React, { useMemo, useState } from 'react';
import {
  FileText,
  Heart,
  Highlighter,
  Lock,
  MessageSquare,
  Pencil,
  Search,
  Unlock,
} from 'lucide-react';
import {
  ALL_GENRES,
  CritiqueRound,
  Genre,
  Highlight,
  LiteraryWork,
  PeerReview,
} from '../types';
import { computeRoundProgress, computeWorkMetrics } from '../utils/analytics';
import { countChineseWords, estimateReadMinutes } from '../utils/anonymity';
import { WorkCover } from './WorkCover';

interface IssueHomeViewProps {
  mode: 'current' | 'archive';
  rounds: CritiqueRound[];
  works: LiteraryWork[];
  highlights: Highlight[];
  reviews: PeerReview[];
  onOpenWork: (workId: string) => void;
  onEditOwnWork: (work: LiteraryWork) => void;
  onGoToRounds: () => void;
  onGoToAnalytics: () => void;
}

export function IssueHomeView({
  mode,
  rounds,
  works,
  highlights,
  reviews,
  onOpenWork,
  onEditOwnWork,
  onGoToRounds,
  onGoToAnalytics,
}: IssueHomeViewProps) {
  const [genreFilter, setGenreFilter] = useState<'all' | Genre>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeRound = useMemo(
    () => rounds.find((r) => r.status === 'blind') ?? rounds[0],
    [rounds]
  );

  const roundProgress = useMemo(
    () => (activeRound ? computeRoundProgress(activeRound, works, reviews) : null),
    [activeRound, works, reviews]
  );

  const baseWorks = useMemo(
    () =>
      mode === 'current' && activeRound
        ? works.filter((w) => w.roundId === activeRound.id)
        : works,
    [mode, activeRound, works]
  );

  // Genre classification summary for the issue (no forced theme)
  const genreSummary = useMemo(() => {
    return ALL_GENRES.map((genre) => {
      const items = baseWorks.filter((w) => w.genre === genre);
      return {
        genre,
        count: items.length,
        words: items.reduce((sum, w) => sum + countChineseWords(w.paragraphs), 0),
      };
    });
  }, [baseWorks]);

  const totalWordsInScope = useMemo(
    () => baseWorks.reduce((sum, w) => sum + countChineseWords(w.paragraphs), 0),
    [baseWorks]
  );

  const displayedWorks = useMemo(() => {
    return baseWorks.filter((w) => {
      if (genreFilter !== 'all' && w.genre !== genreFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const inTitle = w.title.toLowerCase().includes(q);
        const inTags = w.tags.some((t) => t.toLowerCase().includes(q));
        const inSubtitle = (w.subtitle ?? '').toLowerCase().includes(q);
        if (!inTitle && !inTags && !inSubtitle) return false;
      }
      return true;
    });
  }, [baseWorks, genreFilter, searchQuery]);

  const metricsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeWorkMetrics>>();
    works.forEach((w) => {
      map.set(w.id, computeWorkMetrics(w, rounds, highlights, reviews));
    });
    return map;
  }, [works, rounds, highlights, reviews]);

  const formatSourceLabel = (work: LiteraryWork) => {
    if (!work.sourceFile) return null;
    if (work.sourceFile.format === 'word') return 'Word';
    if (work.sourceFile.format === 'pdf') return 'PDF';
    return null;
  };

  return (
    <div className="max-w-[1120px] mx-auto px-6 md:px-10 py-12 md:py-16 space-y-12">
      {mode === 'current' && activeRound ? (
        /* Literary Quarterly Issue Masthead (Harvest / Paris Review / ONE inspired) */
        <header className="editorial-rule-double pb-9 space-y-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs tracking-[0.14em] text-[#7D776E]">
                <span className="font-serif italic text-sm tracking-normal text-[#1E4D3B]">
                  Issue No. {String(activeRound.issueNumber).padStart(2, '0')}
                </span>
                <span aria-hidden="true">/</span>
                <span className="inline-flex items-center gap-1.5 text-[#4A463F]">
                  {activeRound.status === 'blind' ? (
                    <Lock className="w-3 h-3 text-[#8E3B46]" />
                  ) : (
                    <Unlock className="w-3 h-3 text-[#1E4D3B]" />
                  )}
                  {activeRound.status === 'blind' ? '双盲匿名互评中' : '互评已揭晓署名'}
                </span>
                <span aria-hidden="true">/</span>
                <span className="font-mono tabular-nums tracking-normal">
                  截稿 {activeRound.deadline}
                </span>
              </div>

              <h1 className="font-serif text-3xl md:text-[42px] font-medium tracking-[0.03em] leading-[1.2] text-[#181715]">
                第 {activeRound.issueNumber} 期文稿目次
              </h1>

              <p className="font-serif text-[14.5px] text-[#666159] leading-[1.9] max-w-xl">
                不设固定主题，共收 {baseWorks.length} 篇稿件、{totalWordsInScope.toLocaleString()} 字；可按体裁浏览，任凭直觉择一篇先读。
              </p>
            </div>

            {/* Quiet Literary Quarterly Colophon Progress */}
            <div className="w-full md:w-64 space-y-2.5 shrink-0">
              {roundProgress && (
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-[11px] font-mono tabular-nums text-[#7D776E]">
                    <span>
                      互评进度 {roundProgress.completedReviews}/{roundProgress.targetReviews}
                    </span>
                    <span className="text-[#181715]">{roundProgress.percentage}%</span>
                  </div>
                  <div className="w-full h-[2px] bg-[#E5E0D5] overflow-hidden">
                    <div
                      className="h-full bg-[#1E4D3B] transition-all duration-500"
                      style={{ width: `${roundProgress.percentage}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs font-serif text-[#666159]">
                <button
                  type="button"
                  onClick={onGoToRounds}
                  className="hover:text-[#181715] underline underline-offset-4 decoration-[#D8D2C6] hover:decoration-[#181715] transition-colors cursor-pointer"
                >
                  揭晓署名与规约
                </button>
                <button
                  type="button"
                  onClick={onGoToAnalytics}
                  className="text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer"
                >
                  反馈看板 →
                </button>
              </div>
            </div>
          </div>
        </header>
      ) : (
        <header className="editorial-rule-double pb-8 flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2">
            <p className="font-serif italic text-xs tracking-[0.16em] text-[#7D776E]">
              ARCHIVE · 历期归档
            </p>
            <h1 className="font-serif text-3xl md:text-4xl font-medium tracking-[0.03em] text-[#181715]">
              文库精选
            </h1>
          </div>
          <p className="font-serif text-xs text-[#7D776E]">
            收录历期全部稿件与已揭晓署名佳作，共 {baseWorks.length} 篇
          </p>
        </header>
      )}

      {/* Pure Typographic Genre Summary & Quiet Search Strip */}
      <section className="space-y-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-4 border-b border-[#E6E1D7]">
          <div
            role="tablist"
            aria-label="作品体裁分类"
            className="flex flex-wrap items-baseline gap-x-6 gap-y-2.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={genreFilter === 'all'}
              onClick={() => setGenreFilter('all')}
              className={`pb-1 text-sm font-serif transition-colors cursor-pointer whitespace-nowrap border-b ${
                genreFilter === 'all'
                  ? 'text-[#181715] border-[#181715] font-medium'
                  : 'text-[#7D776E] border-transparent hover:text-[#181715]'
              }`}
            >
              全部
              <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-65">
                {baseWorks.length}
              </span>
            </button>

            {genreSummary.map((item) => {
              const isSelected = genreFilter === item.genre;
              return (
                <button
                  key={item.genre}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() =>
                    setGenreFilter((prev) => (prev === item.genre ? 'all' : item.genre))
                  }
                  className={`pb-1 text-sm font-serif transition-colors cursor-pointer whitespace-nowrap border-b ${
                    isSelected
                      ? 'text-[#1E4D3B] border-[#1E4D3B] font-medium'
                      : item.count > 0
                        ? 'text-[#5A554E] border-transparent hover:text-[#181715]'
                        : 'text-[#B2ACA2] border-transparent hover:text-[#7D776E]'
                  }`}
                >
                  {item.genre}
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-65">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-52">
            <Search className="w-3.5 h-3.5 text-[#9A948A] absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="检索篇名或标签…"
              className="w-full pl-5 pr-2 py-1 text-xs bg-transparent border-b border-[#DCD6CA] focus:outline-none focus:border-[#181715] placeholder:text-[#A49E94]"
            />
          </div>
        </div>

        {/* Equal-Weight Literary Quarterly Gallery Grid */}
        {displayedWorks.length === 0 ? (
          <div className="py-20 text-center space-y-2.5">
            <p className="font-serif text-base text-[#5A554E]">此分类下暂无稿件</p>
            <p className="text-xs text-[#8E887E]">
              切换至「全部」浏览本期所有文稿，或点击右上角投稿。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-11 gap-y-14">
            {displayedWorks.map((work, idx) => {
              const round = rounds.find((r) => r.id === work.roundId);
              const metrics = metricsMap.get(work.id);
              const words = countChineseWords(work.paragraphs);
              const mins = estimateReadMinutes(work.paragraphs);
              const openingExcerpt = work.paragraphs[0] ?? '';
              const orderNum = String(idx + 1).padStart(2, '0');
              const sourceLabel = formatSourceLabel(work);

              return (
                <article
                  key={work.id}
                  onClick={() => onOpenWork(work.id)}
                  className="group cursor-pointer flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-5">
                    {/* Framed Editorial Cover Plate */}
                    <div className="overflow-hidden border border-[#E6E1D7] bg-[#F2EFE8]">
                      <WorkCover
                        title={work.title}
                        genre={work.genre}
                        issueNumber={round?.issueNumber}
                        coverImage={work.coverImage}
                        coverDesign={work.coverDesign}
                        aspectClass="aspect-[16/10]"
                        compact
                        className="group-hover:scale-[1.02] transition-transform duration-700"
                      />
                    </div>

                    {/* Textual Column */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8A847A]">
                        <span className="font-mono tabular-nums text-[#A49E94]">{orderNum}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-serif text-[#1E4D3B]">{work.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{words} 字</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{mins} 分钟</span>
                        {mode === 'archive' && round && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>第 {round.issueNumber} 期</span>
                          </>
                        )}
                        {sourceLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <FileText className="w-2.5 h-2.5" />
                              {sourceLabel}
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-serif text-[22px] md:text-[24px] font-medium tracking-[0.01em] text-[#181715] group-hover:text-[#1E4D3B] transition-colors leading-snug">
                        {work.title}
                      </h2>

                      {work.subtitle && (
                        <p className="font-serif text-xs text-[#7D776E] leading-relaxed">
                          {work.subtitle}
                        </p>
                      )}

                      <p className="font-serif text-[14.5px] text-[#4C4842] leading-[1.95] line-clamp-3">
                        {openingExcerpt}
                      </p>
                    </div>
                  </div>

                  {/* Whisper-Quiet Bottom Hairline Metadata */}
                  <div className="pt-4 border-t border-[#E8E3D9] flex items-center justify-between gap-3 text-xs text-[#7D776E]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        {work.isAuthorAnonymous ? (
                          <Lock className="w-3 h-3 text-[#9B958B] shrink-0" />
                        ) : (
                          <Unlock className="w-3 h-3 text-[#1E4D3B] shrink-0" />
                        )}
                        <span className="font-serif truncate text-[#3E3A35]">
                          {work.authorDisplayName}
                        </span>
                        {work.isOwnWork && work.isAuthorAnonymous && (
                          <span className="text-[11px] text-[#9B958B] shrink-0">（我）</span>
                        )}
                      </span>

                      {work.isOwnWork && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditOwnWork(work);
                          }}
                          className="inline-flex items-center gap-1 text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer shrink-0"
                        >
                          <Pencil className="w-3 h-3" />
                          编辑
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3.5 font-mono tabular-nums text-[11px] shrink-0">
                      <span className="inline-flex items-center gap-1" title="划线">
                        <Highlighter className="w-3 h-3 opacity-60" />
                        {metrics?.highlightCount ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1" title="批注与评议">
                        <MessageSquare className="w-3 h-3 opacity-60" />
                        {(metrics?.annotationCount ?? 0) + (metrics?.reviewCount ?? 0)}
                      </span>
                      <span className="inline-flex items-center gap-1" title="赞赏">
                        <Heart className="w-3 h-3 opacity-60" />
                        {work.likesCount}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
