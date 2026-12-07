import React, { useState } from 'react';
import { Loader2, Lock, Plus, Unlock } from 'lucide-react';
import { CritiqueRound, LiteraryWork, Member, PeerReview } from '../types';
import { computeRoundProgress } from '../utils/analytics';

interface WorkshopRoundsViewProps {
  rounds: CritiqueRound[];
  works: LiteraryWork[];
  reviews: PeerReview[];
  currentMember: Member | null;
  onRequireAuth: () => void;
  onToggleRoundReveal: (roundId: string) => Promise<void>;
  onCreateRound: (title: string, themePrompt: string, deadline: string) => Promise<void>;
  onOpenWork: (workId: string) => void;
}

export function WorkshopRoundsView({
  rounds,
  works,
  reviews,
  currentMember,
  onRequireAuth,
  onToggleRoundReveal,
  onCreateRound,
  onOpenWork,
}: WorkshopRoundsViewProps) {
  const [confirmRevealId, setConfirmRevealId] = useState<string | null>(null);
  const [togglingRoundId, setTogglingRoundId] = useState<string | null>(null);
  const [showNewRoundForm, setShowNewRoundForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newDeadline, setNewDeadline] = useState('2026-12-28');
  const [isCreating, setIsCreating] = useState(false);

  const handleOpenNewForm = () => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    setShowNewRoundForm((v) => !v);
  };

  const handleCreateRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    setIsCreating(true);
    try {
      await onCreateRound(newTitle.trim(), newPrompt.trim(), newDeadline);
      setNewTitle('');
      setNewPrompt('');
      setShowNewRoundForm(false);
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleReveal = async (roundId: string) => {
    if (!currentMember) {
      onRequireAuth();
      return;
    }
    setTogglingRoundId(roundId);
    try {
      await onToggleRoundReveal(roundId);
      setConfirmRevealId(null);
    } finally {
      setTogglingRoundId(null);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-6 md:px-10 py-12 md:py-16 space-y-12">
      {/* Fine-Press Header */}
      <header className="editorial-rule-double pb-8 flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2.5">
          <p className="text-[11px] font-serif uppercase tracking-[0.22em] text-[#8A8377]">
            PROTOCOL · 双盲机制与期次管理
          </p>
          <h1 className="font-serif text-3xl md:text-[38px] font-medium tracking-[0.02em] text-[#181715] leading-[1.2]">
            写作互助规约与揭晓控制
          </h1>
        </div>

        <button
          type="button"
          onClick={handleOpenNewForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xs border border-[#181715] text-[#181715] hover:bg-[#181715] hover:text-[#F9F7F2] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          开启新一期互评
        </button>
      </header>

      {/* New Round Form */}
      {showNewRoundForm && (
        <form
          onSubmit={handleCreateRound}
          className="p-6 bg-[#FCFBF8] border border-[#E6E1D7] rounded-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-base font-medium">发起新盲评期次（不限主题）</h2>
            <button
              type="button"
              onClick={() => setShowNewRoundForm(false)}
              className="text-xs text-[#746E64] hover:text-[#181715] cursor-pointer"
            >
              收起
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#5C5851] mb-1">期次名称（选填，留空则自动按期号命名）</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="留空则默认「第 N 期自由互评」"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5C5851] mb-1">盲评截止日期 *</label>
              <input
                type="date"
                required
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#5C5851] mb-1">本期补充说明（选填，不设主题可留空）</label>
            <textarea
              rows={2}
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="可留空，或写一句本轮互评节奏提醒……"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2DDD3] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xs bg-[#181715] text-[#F9F7F2] hover:bg-[#1E4D3B] disabled:opacity-60 cursor-pointer"
            >
              {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              创建并以盲评状态开启
            </button>
          </div>
        </form>
      )}

      {/* 3-Step Blind Review Protocol */}
      <section className="grid grid-cols-1 md:grid-cols-3 border-y border-[#E6E1D7] bg-[#FCFBF8]/80 divide-y md:divide-y-0 md:divide-x divide-[#E6E1D7]">
        <div className="p-6">
          <p className="font-mono text-xs text-[#1E4D3B]">01 · 投稿即匿名</p>
          <h2 className="mt-2 font-serif text-base font-medium text-[#181715]">
            消除先入为主的身份滤镜
          </h2>
          <p className="mt-2 text-xs leading-[1.8] text-[#6E6960]">
            无论短篇、诗歌还是非虚构，投稿进入当期盲评池后由云端自动隐藏作者笔名，仅以天干编号示人；作者本人仍可随时修改自己的稿件，且仅本人可见编辑入口。
          </p>
        </div>

        <div className="p-6">
          <p className="font-mono text-xs text-[#1E4D3B]">02 · 双盲文学评议</p>
          <h2 className="mt-2 font-serif text-base font-medium text-[#181715]">
            直率的建设性讨论空间
          </h2>
          <p className="mt-2 text-xs leading-[1.8] text-[#6E6960]">
            评议人在文内划线、批注与撰写文学评议（支持语言、结构、情感、思想等细项，不强制打分）时同样匿名，既方便追问讨论，也避免人情顾虑。
          </p>
        </div>

        <div className="p-6">
          <p className="font-mono text-xs text-[#1E4D3B]">03 · 互评完成揭晓署名</p>
          <h2 className="mt-2 font-serif text-base font-medium text-[#181715]">
            全期同步解锁作者与评议人
          </h2>
          <p className="mt-2 text-xs leading-[1.8] text-[#6E6960]">
            当每篇稿件达到目标互评份数，或由小组成员触发揭晓后，该期全部作品、批注与反馈看板将同步恢复真实笔名，沉淀入文库精选。
          </p>
        </div>
      </section>

      {/* Rounds List & Reveal Management */}
      <section className="space-y-6">
        <h2 className="font-serif text-xl font-semibold text-[#1C1B19]">期次进度与署名揭晓</h2>

        <div className="space-y-5">
          {rounds.map((round) => {
            const progress = computeRoundProgress(round, works, reviews);
            const roundWorks = works.filter((w) => w.roundId === round.id);
            const isConfirming = confirmRevealId === round.id;
            const isBusy = togglingRoundId === round.id;

            return (
              <div
                key={round.id}
                className="p-6 bg-white border border-[#E5E1D8] rounded-sm space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C6860]">
                      <span className="font-mono tabular-nums font-medium text-[#1C1B19]">
                        第 {round.issueNumber} 期
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          round.status === 'blind' ? 'text-[#9F3647]' : 'text-[#1E4D3B]'
                        }`}
                      >
                        {round.status === 'blind' ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        {round.status === 'blind' ? '盲评进行中（作者与评议人匿名）' : '互评已完成 · 已揭晓署名'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {round.status === 'blind'
                          ? `截止 ${round.deadline}`
                          : `揭晓于 ${round.revealedAt ?? round.deadline}`}
                      </span>
                    </div>

                    <h3 className="font-serif text-2xl font-semibold text-[#1C1B19]">
                      {round.title}
                    </h3>
                    <p className="text-sm text-[#5C5851] leading-relaxed">{round.themePrompt}</p>
                  </div>

                  {/* Reveal / Re-mask Action */}
                  <div className="shrink-0">
                    {round.status === 'blind' ? (
                      isConfirming ? (
                        <div className="p-3 rounded border border-[#1E4D3B]/40 bg-[#FAF9F7] space-y-2 text-xs">
                          <p className="text-[#1C1B19] font-medium">
                            确认揭晓第 {round.issueNumber} 期全部 {roundWorks.length} 篇稿件的作者与评议人署名？
                          </p>
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setConfirmRevealId(null)}
                              className="px-2.5 py-1 text-[#6C6860] hover:text-[#1C1B19] cursor-pointer"
                            >
                              暂不揭晓
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleReveal(round.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#1E4D3B] text-white font-medium hover:bg-[#173D2E] disabled:opacity-60 cursor-pointer"
                            >
                              {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                              确认揭晓署名
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentMember) {
                              onRequireAuth();
                              return;
                            }
                            setConfirmRevealId(round.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded bg-[#1E4D3B] text-white hover:bg-[#173D2E] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          完成互评并揭晓署名
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleReveal(round.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded border border-[#DDD8CE] text-[#5C5851] hover:border-[#1C1B19] hover:text-[#1C1B19] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        切回盲评状态（体验匿名视图）
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#6C6860]">
                    <span>
                      本轮互评进度：{progress.completedReviews} 份深度评议（目标至少{' '}
                      {progress.targetReviews} 份）
                    </span>
                    <span className="font-medium text-[#1C1B19]">{progress.percentage}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-[#EFECE6] rounded-xs overflow-hidden">
                    <div
                      className="h-full bg-[#1E4D3B] transition-all duration-300"
                      style={{ width: `${progress.percentage}%` }}
                    />
                  </div>
                </div>

                {/* Per-Manuscript Status List */}
                <div className="pt-2 border-t border-[#EFECE6] divide-y divide-[#F3F0EA]">
                  {roundWorks.map((w) => {
                    const workReviewCount = reviews.filter((r) => r.workId === w.id).length;
                    const metTarget = workReviewCount >= round.requiredReviewsPerWork;
                    return (
                      <div
                        key={w.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs text-[#7D7870] w-16 shrink-0">{w.genre}</span>
                          <button
                            type="button"
                            onClick={() => onOpenWork(w.id)}
                            className="font-serif font-medium text-[#1C1B19] hover:text-[#1E4D3B] truncate cursor-pointer text-left"
                          >
                            {w.title}
                          </button>
                          {w.isOwnWork && (
                            <span className="text-[11px] font-medium text-[#1E4D3B] shrink-0">
                              · 我的作品
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-5 text-xs font-mono tabular-nums text-[#6C6860]">
                          <span>{w.authorDisplayName}</span>
                          <span className={metTarget ? 'text-[#1E4D3B] font-medium' : ''}>
                            已评 {workReviewCount}/{round.requiredReviewsPerWork}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
