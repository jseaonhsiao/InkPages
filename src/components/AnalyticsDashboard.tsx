import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Lock, RotateCcw, SlidersHorizontal, Unlock } from 'lucide-react';
import {
  ALL_GENRES,
  CraftScores,
  CritiqueRound,
  Genre,
  Highlight,
  LiteraryWork,
  PeerReview,
} from '../types';
import {
  computeGenreDistribution,
  computeRoundProgress,
  computeWorkMetrics,
} from '../utils/analytics';

interface AnalyticsDashboardProps {
  works: LiteraryWork[];
  rounds: CritiqueRound[];
  allTags: string[];
  highlights: Highlight[];
  reviews: PeerReview[];
  onOpenWork: (workId: string) => void;
}

type SortKey = 'score' | 'highlights' | 'annotations' | 'likes';

function CraftRadarChart({
  filteredScores,
  baselineScores,
}: {
  filteredScores: CraftScores;
  baselineScores: CraftScores;
}) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 76;

  // Axes: Top (language), Right (structure), Bottom (emotion), Left (depth)
  const axes = [
    { key: 'language' as const, label: '语言质感', angle: -Math.PI / 2 },
    { key: 'structure' as const, label: '结构节奏', angle: 0 },
    { key: 'emotion' as const, label: '情感共鸣', angle: Math.PI / 2 },
    { key: 'depth' as const, label: '立意深度', angle: Math.PI },
  ];

  const toPoint = (score: number, angle: number) => {
    // Map score 3.0..5.0 (or 0 -> 0) onto radius 0.25..1.0
    const normalized = score <= 0 ? 0.1 : Math.max(0.15, Math.min(1, (score - 2.5) / 2.5));
    const r = normalized * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const makePath = (scores: CraftScores) => {
    const pts = axes.map((a) => toPoint(scores[a.key], a.angle));
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
  };

  const gridRings = [0.33, 0.66, 1.0];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="shrink-0 overflow-visible"
        role="img"
        aria-label="四维创作质量雷达图"
      >
        {/* Concentric diamond grid */}
        {gridRings.map((ring) => {
          const ringPts = axes.map((a) => ({
            x: cx + Math.cos(a.angle) * maxR * ring,
            y: cy + Math.sin(a.angle) * maxR * ring,
          }));
          const d =
            ringPts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(' ') + ' Z';
          return (
            <path
              key={ring}
              d={d}
              fill="none"
              stroke="#E5E1D8"
              strokeWidth="1"
            />
          );
        })}

        {/* Axis lines */}
        {axes.map((a) => (
          <line
            key={a.key}
            x1={cx}
            y1={cy}
            x2={cx + Math.cos(a.angle) * maxR}
            y2={cy + Math.sin(a.angle) * maxR}
            stroke="#E5E1D8"
            strokeWidth="1"
          />
        ))}

        {/* Baseline polygon (all works average) */}
        <path
          d={makePath(baselineScores)}
          fill="rgba(108, 104, 96, 0.08)"
          stroke="#A8A297"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Active filtered polygon */}
        <path
          d={makePath(filteredScores)}
          fill="rgba(30, 77, 59, 0.14)"
          stroke="#1E4D3B"
          strokeWidth="1.75"
        />

        {/* Data points */}
        {axes.map((a) => {
          const pt = toPoint(filteredScores[a.key], a.angle);
          return (
            <circle
              key={a.key}
              cx={pt.x}
              cy={pt.y}
              r="3"
              fill="#1E4D3B"
            />
          );
        })}

        {/* Labels */}
        <text x={cx} y={cy - maxR - 12} textAnchor="middle" className="fill-[#4B4842] text-[11px]">
          语言质感
        </text>
        <text x={cx + maxR + 10} y={cy + 4} textAnchor="start" className="fill-[#4B4842] text-[11px]">
          结构节奏
        </text>
        <text x={cx} y={cy + maxR + 18} textAnchor="middle" className="fill-[#4B4842] text-[11px]">
          情感共鸣
        </text>
        <text x={cx - maxR - 10} y={cy + 4} textAnchor="end" className="fill-[#4B4842] text-[11px]">
          立意深度
        </text>
      </svg>

      {/* Dimension numeric breakdown */}
      <div className="flex-1 w-full space-y-2.5">
        {axes.map((a) => {
          const val = filteredScores[a.key];
          const base = baselineScores[a.key];
          const delta = Number((val - base).toFixed(2));
          return (
            <div
              key={a.key}
              className="flex items-center justify-between py-1.5 border-b border-[#EFECE6] last:border-b-0 text-xs"
            >
              <span className="text-[#5C5851]">{a.label}</span>
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="font-semibold text-[#1C1B19]">
                  {val > 0 ? val.toFixed(2) : '—'}
                </span>
                <span
                  className={`w-12 text-right text-[11px] ${
                    delta > 0
                      ? 'text-[#1E4D3B]'
                      : delta < 0
                        ? 'text-[#9F3647]'
                        : 'text-[#8D887F]'
                  }`}
                >
                  {val > 0 ? (delta >= 0 ? `+${delta.toFixed(2)}` : delta.toFixed(2)) : '0.00'}
                </span>
              </div>
            </div>
          );
        })}
        <p className="pt-1 text-[11px] text-[#7D7870]">
          虚线为全小组均值，实线为当前筛选范围的四维均值。
        </p>
      </div>
    </div>
  );
}

export function AnalyticsDashboard({
  works,
  rounds,
  allTags,
  highlights,
  reviews,
  onOpenWork,
}: AnalyticsDashboardProps) {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<'all' | Genre>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'blind' | 'revealed'>('all');
  const [highQualityOnly, setHighQualityOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('score');

  const allMetrics = useMemo(
    () => works.map((w) => computeWorkMetrics(w, rounds, highlights, reviews)),
    [works, rounds, highlights, reviews]
  );

  // Tag counts across all works (supports both default and custom/AI-added tags)
  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allTags.forEach((t) => {
      counts[t] = 0;
    });
    allMetrics.forEach((m) => {
      m.allTags.forEach((t) => {
        counts[t] = (counts[t] ?? 0) + 1;
      });
    });
    return counts;
  }, [allMetrics, allTags]);

  // Filtered works
  const filteredMetrics = useMemo(() => {
    return allMetrics
      .filter((m) => {
        if (selectedGenre !== 'all' && m.work.genre !== selectedGenre) return false;
        if (statusFilter !== 'all' && m.round?.status !== statusFilter) return false;
        if (highQualityOnly && !m.isHighQuality) return false;
        if (selectedTags.length > 0) {
          // Match works containing ALL selected tags
          const hasAll = selectedTags.every((t) => m.allTags.includes(t));
          if (!hasAll) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'score') return b.compositeScore - a.compositeScore;
        if (sortBy === 'highlights') return b.highlightCount - a.highlightCount;
        if (sortBy === 'annotations') return b.annotationCount - a.annotationCount;
        return b.totalLikes - a.totalLikes;
      });
  }, [allMetrics, selectedGenre, statusFilter, highQualityOnly, selectedTags, sortBy]);

  // Aggregate KPI metrics
  const totalHighlights = highlights.length;
  const totalAnnotations = highlights.filter((h) => h.note && h.note.trim()).length;
  const highQualityCount = allMetrics.filter((m) => m.isHighQuality).length;

  const activeRound = rounds.find((r) => r.status === 'blind') ?? rounds[0];
  const activeRoundProgress = activeRound
    ? computeRoundProgress(activeRound, works, reviews)
    : null;

  const genreStats = useMemo(() => computeGenreDistribution(allMetrics), [allMetrics]);
  const maxGenreHighlights = Math.max(1, ...genreStats.map((g) => g.totalHighlights + g.count));

  const computeAverageCraft = (list: typeof allMetrics): CraftScores => {
    const rated = list.filter((m) => m.scoredReviewCount > 0);
    if (rated.length === 0) return { language: 0, structure: 0, emotion: 0, depth: 0 };
    return {
      language: Number(
        (rated.reduce((s, m) => s + m.averageScores.language, 0) / rated.length).toFixed(2)
      ),
      structure: Number(
        (rated.reduce((s, m) => s + m.averageScores.structure, 0) / rated.length).toFixed(2)
      ),
      emotion: Number(
        (rated.reduce((s, m) => s + m.averageScores.emotion, 0) / rated.length).toFixed(2)
      ),
      depth: Number(
        (rated.reduce((s, m) => s + m.averageScores.depth, 0) / rated.length).toFixed(2)
      ),
    };
  };

  const baselineCraft = useMemo(() => computeAverageCraft(allMetrics), [allMetrics]);
  const filteredCraft = useMemo(() => computeAverageCraft(filteredMetrics), [filteredMetrics]);

  // Annotation sentiment breakdown within filtered works
  const filteredWorkIds = useMemo(
    () => new Set(filteredMetrics.map((m) => m.work.id)),
    [filteredMetrics]
  );
  const filteredHighlights = useMemo(
    () => highlights.filter((h) => filteredWorkIds.has(h.workId)),
    [highlights, filteredWorkIds]
  );

  const sentimentStats = useMemo(() => {
    const total = Math.max(1, filteredHighlights.length);
    const appreciation = filteredHighlights.filter(
      (h) => !h.noteType || h.noteType === 'appreciation'
    ).length;
    const suggestion = filteredHighlights.filter((h) => h.noteType === 'suggestion').length;
    const question = filteredHighlights.filter((h) => h.noteType === 'question').length;
    return {
      total: filteredHighlights.length,
      appreciation,
      suggestion,
      question,
      appPct: Math.round((appreciation / total) * 100),
      sugPct: Math.round((suggestion / total) * 100),
      quePct: Math.round((question / total) * 100),
    };
  }, [filteredHighlights]);

  // Top resonated golden sentences within filtered works
  const topPassages = useMemo(() => {
    return [...filteredHighlights]
      .sort((a, b) => b.likesCount - a.likesCount)
      .slice(0, 3);
  }, [filteredHighlights]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const resetFilters = () => {
    setSelectedTags([]);
    setSelectedGenre('all');
    setStatusFilter('all');
    setHighQualityOnly(false);
    setSortBy('score');
  };

  const hasActiveFilter =
    selectedTags.length > 0 ||
    selectedGenre !== 'all' ||
    statusFilter !== 'all' ||
    highQualityOnly;

  return (
    <div className="max-w-[1160px] mx-auto px-6 md:px-10 py-12 md:py-16 space-y-12">
      {/* Fine-Press Masthead */}
      <header className="editorial-rule-double pb-8 flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2.5">
          <p className="text-[11px] font-serif uppercase tracking-[0.22em] text-[#8A8377]">
            ARCHIVE INDEX · 创作与反馈统计
          </p>
          <h1 className="font-serif text-3xl md:text-[38px] font-medium tracking-[0.02em] text-[#181715] leading-[1.2]">
            反馈看板与高质量筛选
          </h1>
        </div>
        <p className="font-serif text-sm text-[#6E6960] max-w-md leading-[1.85]">
          汇总多体裁作品的划线密度、批注倾向与四维评议；盲评期内的稿件在看板中同样保持作者匿名。
        </p>
      </header>

      {/* 4-Column Quantitative KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E6E1D7] bg-[#FCFBF8]/80 divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1D7]">
        <div className="p-6">
          <p className="text-xs text-[#746E64]">小组累计作品</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-medium text-[#181715]">
              {works.length}
            </span>
            <span className="text-xs text-[#746E64]">篇 · 覆盖 5 种体裁</span>
          </div>
          <p className="mt-2 text-xs text-[#7D7870] font-mono tabular-nums">
            共 {works.reduce((s, w) => s + w.paragraphs.join('').length, 0).toLocaleString()} 字
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs text-[#6C6860]">划线与批注互动</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#1C1B19]">
              {totalHighlights}
            </span>
            <span className="text-xs text-[#6C6860]">处划线</span>
          </div>
          <p className="mt-2 text-xs text-[#7D7870] font-mono tabular-nums">
            含 {totalAnnotations} 条有效批注 · 篇均 {(totalHighlights / Math.max(1, works.length)).toFixed(1)} 处
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs text-[#6C6860]">
            当期互评进度（第 {activeRound?.issueNumber ?? '—'} 期）
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#1E4D3B]">
              {activeRoundProgress?.percentage ?? 0}%
            </span>
            <span className="text-xs text-[#6C6860]">
              {activeRound?.status === 'blind' ? '盲评进行中' : '已揭晓署名'}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7D7870] font-mono tabular-nums">
            已收 {reviews.length} 份结构化总评
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs text-[#6C6860]">高质量精选篇目</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#1C1B19]">
              {highQualityCount}
            </span>
            <span className="text-xs text-[#6C6860]">篇（高赞或 ≥ 4.5）</span>
          </div>
          <p className="mt-2 text-xs text-[#7D7870] font-mono tabular-nums">
            占比 {Math.round((highQualityCount / Math.max(1, works.length)) * 100)}% · 已打分均分{' '}
            {baselineCraft.language > 0
              ? (
                  (baselineCraft.language +
                    baselineCraft.structure +
                    baselineCraft.emotion +
                    baselineCraft.depth) /
                  4
                ).toFixed(2)
              : '—'}
          </p>
        </div>
      </section>

      {/* Analytical Visuals Grid: Genre Distribution + 4D Craft Radar & Sentiment */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Genre Breakdown */}
        <div className="lg:col-span-6 p-6 bg-white border border-[#E5E1D8] rounded-sm flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-6">
              <h2 className="font-serif text-lg font-semibold text-[#1C1B19]">
                各体裁投稿与反馈热度
              </h2>
              <span className="text-xs text-[#7D7870]">点击体裁可直接联动下方筛选</span>
            </div>

            <div className="space-y-4">
              {genreStats.map((g) => {
                const isSelected = selectedGenre === g.genre;
                const barWidth = Math.max(
                  8,
                  Math.round(((g.totalHighlights + g.count) / maxGenreHighlights) * 100)
                );
                return (
                  <button
                    key={g.genre}
                    type="button"
                    onClick={() =>
                      setSelectedGenre((prev) => (prev === g.genre ? 'all' : g.genre))
                    }
                    className={`w-full text-left p-2.5 -mx-2.5 rounded transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F2EFE8]' : 'hover:bg-[#FAF9F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span
                        className={`font-medium ${
                          isSelected ? 'text-[#1E4D3B]' : 'text-[#1C1B19]'
                        }`}
                      >
                        {g.genre}
                      </span>
                      <span className="font-mono tabular-nums text-[#6C6860]">
                        {g.count} 篇 · {g.totalHighlights} 划线 · 均分{' '}
                        {g.avgScore > 0 ? g.avgScore.toFixed(2) : '—'}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#F1EEE8] rounded-xs overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isSelected ? 'bg-[#1E4D3B]' : 'bg-[#6F877B]'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Annotation Sentiment Composition */}
          <div className="mt-8 pt-6 border-t border-[#EFECE6]">
            <div className="flex items-baseline justify-between text-xs mb-2.5">
              <span className="font-medium text-[#1C1B19]">当前筛选范围批注倾向分布</span>
              <span className="font-mono tabular-nums text-[#6C6860]">
                共 {sentimentStats.total} 条划线记录
              </span>
            </div>
            <div className="w-full h-2.5 flex rounded-xs overflow-hidden bg-[#F1EEE8]">
              {sentimentStats.total > 0 && (
                <>
                  <div
                    style={{ width: `${sentimentStats.appPct}%` }}
                    className="bg-[#1E4D3B]"
                    title={`赞赏共鸣 ${sentimentStats.appreciation} 条`}
                  />
                  <div
                    style={{ width: `${sentimentStats.sugPct}%` }}
                    className="bg-[#B88435]"
                    title={`修改建议 ${sentimentStats.suggestion} 条`}
                  />
                  <div
                    style={{ width: `${sentimentStats.quePct}%` }}
                    className="bg-[#9F3647]"
                    title={`商榷探讨 ${sentimentStats.question} 条`}
                  />
                </>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#6C6860] font-mono tabular-nums">
              <span>赞赏共鸣 {sentimentStats.appreciation} ({sentimentStats.appPct}%)</span>
              <span>修改建议 {sentimentStats.suggestion} ({sentimentStats.sugPct}%)</span>
              <span>商榷探讨 {sentimentStats.question} ({sentimentStats.quePct}%)</span>
            </div>
          </div>
        </div>

        {/* Right: Four-Dimension Craft Radar */}
        <div className="lg:col-span-6 p-6 bg-white border border-[#E5E1D8] rounded-sm flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-6">
              <h2 className="font-serif text-lg font-semibold text-[#1C1B19]">
                四维创作质量画像
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#6C6860]">
                基于 {filteredMetrics.length} 篇筛选作品
              </span>
            </div>

            <CraftRadarChart
              filteredScores={filteredCraft}
              baselineScores={baselineCraft}
            />
          </div>

          {/* High-Frequency Golden Passages */}
          <div className="mt-8 pt-6 border-t border-[#EFECE6]">
            <h3 className="text-xs font-medium text-[#6C6860] mb-3">
              当前筛选范围高频共鸣句摘
            </h3>
            {topPassages.length === 0 ? (
              <p className="text-xs text-[#8D887F]">当前筛选条件下暂无划线句摘。</p>
            ) : (
              <div className="space-y-3">
                {topPassages.map((hl) => {
                  const targetWork = works.find((w) => w.id === hl.workId);
                  return (
                    <button
                      key={hl.id}
                      type="button"
                      onClick={() => onOpenWork(hl.workId)}
                      className="w-full text-left group flex items-start justify-between gap-3 py-1 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-serif text-xs text-[#262420] leading-relaxed group-hover:text-[#1E4D3B] transition-colors line-clamp-1">
                          “{hl.selectedText}”
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#7D7870]">
                          出自《{targetWork?.title}》 · {hl.likesCount} 人赞赏此条批注
                        </p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#8D887F] group-hover:text-[#1E4D3B] shrink-0 mt-0.5" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Tag-Based High-Quality Creative Works Explorer */}
      <section className="bg-white border border-[#E5E1D8] rounded-sm">
        <div className="p-6 border-b border-[#E5E1D8] space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#1E4D3B]" strokeWidth={1.75} />
              <h2 className="font-serif text-xl font-semibold text-[#1C1B19]">
                按标签筛选高质量创作内容
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#6C6860] ml-1">
                ({filteredMetrics.length} / {works.length})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* High quality threshold toggle */}
              <button
                type="button"
                onClick={() => setHighQualityOnly((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  highQualityOnly
                    ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white'
                    : 'bg-white border-[#DDD8CE] text-[#4B4842] hover:border-[#1E4D3B]'
                }`}
              >
                仅看高质量精选
              </button>

              {/* Round status filter */}
              <div className="flex items-center p-0.5 bg-[#F3F0EA] rounded text-xs">
                {(
                  [
                    { id: 'all', label: '全部期次' },
                    { id: 'blind', label: '盲评中' },
                    { id: 'revealed', label: '已揭晓' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === st.id
                        ? 'bg-white text-[#1C1B19] font-medium shadow-2xs'
                        : 'text-[#6C6860] hover:text-[#1C1B19]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Sort selector */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="排序方式"
                className="px-2.5 py-1.5 text-xs rounded border border-[#DDD8CE] bg-white text-[#1C1B19] cursor-pointer focus:outline-none focus:border-[#1E4D3B]"
              >
                <option value="score">按综合质量分排序</option>
                <option value="highlights">按划线数排序</option>
                <option value="annotations">按批注深度排序</option>
                <option value="likes">按总赞赏数排序</option>
              </select>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#6C6860] hover:text-[#1C1B19] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  重置
                </button>
              )}
            </div>
          </div>

          {/* Genre Filter Row */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#7D7870] mr-1">体裁：</span>
            <button
              type="button"
              onClick={() => setSelectedGenre('all')}
              className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                selectedGenre === 'all'
                  ? 'bg-[#1C1B19] text-white font-medium'
                  : 'bg-[#F5F3EE] text-[#5C5851] hover:bg-[#EBE7DF]'
              }`}
            >
              全部体裁
            </button>
            {ALL_GENRES.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                  selectedGenre === genre
                    ? 'bg-[#1C1B19] text-white font-medium'
                    : 'bg-[#F5F3EE] text-[#5C5851] hover:bg-[#EBE7DF]'
                }`}
              >
                {genre}
              </button>
            ))}
          </div>

          {/* Multi-Select Quality Tag Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#7D7870] mr-1">创作特质标签（含成员自添与 AI 提炼，支持多选交集）：</span>
            {allTags.map((tag) => {
              const active = selectedTags.includes(tag);
              const count = tagCounts[tag] ?? 0;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white font-medium'
                      : 'bg-white border-[#E5E1D8] text-[#4B4842] hover:border-[#1E4D3B]/60'
                  }`}
                >
                  {tag}{' '}
                  <span
                    className={`font-mono tabular-nums ml-0.5 ${
                      active ? 'text-white/80' : 'text-[#8D887F]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* High-Density Ranked Literary Table */}
        {filteredMetrics.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="font-serif text-base text-[#4B4842]">
              没有同时匹配所选标签与体裁条件的作品
            </p>
            <p className="text-xs text-[#7D7870]">
              尝试减少多选标签或取消“仅看高质量精选”限制。
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 px-4 py-2 text-xs font-medium rounded border border-[#1C1B19] text-[#1C1B19] hover:bg-[#1C1B19] hover:text-white transition-colors cursor-pointer"
            >
              清空全部筛选条件
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E1D8] bg-[#FAF9F7] text-xs text-[#6C6860]">
                  <th className="py-3 pl-6 pr-3 font-medium w-12">序号</th>
                  <th className="py-3 px-3 font-medium">作品与特质标签</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">体裁</th>
                  <th className="py-3 px-3 font-medium whitespace-nowrap">作者署名状态</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">划线 / 批注</th>
                  <th className="py-3 px-3 font-medium text-right whitespace-nowrap">总赞赏</th>
                  <th className="py-3 pl-3 pr-6 font-medium text-right whitespace-nowrap">综合质量分</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] text-sm">
                {filteredMetrics.map((m, idx) => (
                  <tr
                    key={m.work.id}
                    onClick={() => onOpenWork(m.work.id)}
                    className="group hover:bg-[#FAF9F7] transition-colors cursor-pointer"
                  >
                    <td className="py-4 pl-6 pr-3 font-mono tabular-nums text-xs text-[#8D887F] align-top">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-4 px-3 align-top max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="font-serif font-medium text-[#1C1B19] group-hover:text-[#1E4D3B] transition-colors">
                          {m.work.title}
                        </span>
                        {m.isHighQuality && (
                          <span className="text-[11px] font-medium text-[#1E4D3B]">
                            · 精选
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#7D7870]">
                        {m.allTags.map((tag, i) => (
                          <React.Fragment key={tag}>
                            {i > 0 && <span aria-hidden="true">·</span>}
                            <span
                              className={
                                selectedTags.includes(tag)
                                  ? 'text-[#1E4D3B] font-medium'
                                  : undefined
                              }
                            >
                              {tag}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </td>
                    <td className="py-4 px-3 text-xs text-[#5C5851] whitespace-nowrap align-top">
                      {m.work.genre}
                    </td>
                    <td className="py-4 px-3 text-xs whitespace-nowrap align-top">
                      <div className="inline-flex items-center gap-1.5 text-[#4B4842]">
                        {m.work.isAuthorAnonymous ? (
                          <Lock className="w-3 h-3 text-[#8D887F]" />
                        ) : (
                          <Unlock className="w-3 h-3 text-[#1E4D3B]" />
                        )}
                        <span>{m.work.authorDisplayName}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8D887F]">
                        第 {m.round?.issueNumber ?? '—'} 期
                      </div>
                    </td>
                    <td className="py-4 px-3 text-right font-mono tabular-nums text-xs text-[#4B4842] whitespace-nowrap align-top">
                      {m.highlightCount} / {m.annotationCount}
                    </td>
                    <td className="py-4 px-3 text-right font-mono tabular-nums text-xs text-[#4B4842] whitespace-nowrap align-top">
                      {m.totalLikes}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right font-mono tabular-nums whitespace-nowrap align-top">
                      <span
                        className={`text-sm font-semibold ${
                          m.compositeScore >= 4.5 ? 'text-[#1E4D3B]' : 'text-[#1C1B19]'
                        }`}
                      >
                        {m.compositeScore > 0
                          ? m.compositeScore.toFixed(2)
                          : m.reviewCount > 0
                            ? '纯书评'
                            : '待评'}
                      </span>
                      <div className="text-[11px] text-[#8D887F]">
                        {m.reviewCount} 份评议
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
