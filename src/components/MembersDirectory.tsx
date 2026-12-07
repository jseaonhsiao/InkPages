import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Lock, Pencil, UserCheck, X } from 'lucide-react';
import { CritiqueRound, Highlight, LiteraryWork, Member, PeerReview } from '../types';
import { countChineseWords } from '../utils/anonymity';
import { AuthorAvatar } from './AuthorAvatar';

interface MembersDirectoryProps {
  members: Member[];
  rounds: CritiqueRound[];
  works: LiteraryWork[];
  highlights: Highlight[];
  reviews: PeerReview[];
  currentMember: Member | null;
  onOpenAuth: (mode: 'login' | 'register' | 'profile') => void;
  onOpenWork: (workId: string) => void;
}

export function MembersDirectory({
  members,
  rounds,
  works,
  highlights,
  reviews,
  currentMember,
  onOpenAuth,
  onOpenWork,
}: MembersDirectoryProps) {
  const [inspectingMemberId, setInspectingMemberId] = useState<string | null>(null);

  const revealedRoundIds = useMemo(
    () => new Set(rounds.filter((r) => r.status === 'revealed').map((r) => r.id)),
    [rounds]
  );

  const blindWorksCount = useMemo(
    () => works.filter((w) => !revealedRoundIds.has(w.roundId)).length,
    [works, revealedRoundIds]
  );

  // Server strips authorId/reviewerId for blind rounds, so stats strictly reflect revealed public works
  const memberStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        revealedWorks: LiteraryWork[];
        revealedReviewsCount: number;
        revealedHighlightsCount: number;
        revealedWords: number;
      }
    >();

    const revealedWorkIdSet = new Set(
      works.filter((w) => revealedRoundIds.has(w.roundId)).map((w) => w.id)
    );

    members.forEach((m) => {
      const revealedWorks = works.filter(
        (w) => w.authorId === m.id && revealedRoundIds.has(w.roundId)
      );
      const revealedReviewsCount = reviews.filter(
        (r) => r.reviewerId === m.id && revealedWorkIdSet.has(r.workId)
      ).length;
      const revealedHighlightsCount = highlights.filter(
        (h) => h.authorId === m.id && revealedWorkIdSet.has(h.workId)
      ).length;
      const revealedWords = revealedWorks.reduce(
        (sum, w) => sum + countChineseWords(w.paragraphs),
        0
      );

      map.set(m.id, {
        revealedWorks,
        revealedReviewsCount,
        revealedHighlightsCount,
        revealedWords,
      });
    });

    return map;
  }, [members, works, reviews, highlights, revealedRoundIds]);

  const inspectingMember = members.find((m) => m.id === inspectingMemberId);
  const inspectingStats = inspectingMember
    ? memberStatsMap.get(inspectingMember.id)
    : undefined;

  return (
    <section
      aria-labelledby="members-directory-heading"
      className="border-t border-[#E6E1D7] bg-[#F3F0E8]/70"
    >
      <div className="max-w-[1160px] mx-auto px-6 md:px-10 py-16 md:py-20 space-y-10">
        {/* Fine-Press Colophon Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-[11px] font-serif uppercase tracking-[0.22em] text-[#8A8377]">
              CONTRIBUTORS · 创作者名录
            </p>
            <h2
              id="members-directory-heading"
              className="font-serif text-2xl md:text-[28px] font-medium tracking-[0.02em] text-[#181715]"
            >
              纸间同行者
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 text-xs text-[#746E64]">
            <div className="flex items-center gap-2 max-w-md leading-relaxed">
              <Lock className="w-3.5 h-3.5 text-[#1E4D3B] shrink-0" strokeWidth={1.6} />
              <span>
                本期 {blindWorksCount} 篇稿件盲评中，名录仅统计已揭晓期次的署名作品。
              </span>
            </div>
            {!currentMember && (
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-3.5 py-1.5 rounded-xs border border-[#181715] text-[#181715] font-medium hover:bg-[#181715] hover:text-[#F9F7F2] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                加入小组
              </button>
            )}
          </div>
        </div>

        {/* Unboxed Hairline-Divided 3-Column Contributor Colophon */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-9">
          {members.map((member) => {
            const stats = memberStatsMap.get(member.id);
            const isCurrent = member.id === currentMember?.id;

            return (
              <article
                key={member.id}
                onClick={() => setInspectingMemberId(member.id)}
                className={`group pt-5 border-t transition-colors cursor-pointer flex flex-col justify-between ${
                  isCurrent
                    ? 'border-[#1E4D3B]'
                    : 'border-[#DDD7CC] hover:border-[#181715]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <AuthorAvatar
                        penName={member.penName}
                        avatarPreset={member.avatarPreset}
                        avatarUrl={member.avatarUrl}
                        size="md"
                      />

                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <h3 className="font-serif text-[17px] font-medium text-[#181715] group-hover:text-[#1E4D3B] transition-colors truncate">
                            {member.penName}
                          </h3>
                          {isCurrent && (
                            <span className="text-[11px] text-[#1E4D3B] shrink-0">· 我</span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#7D766C] mt-0.5 truncate">
                          {member.role}
                          {member.city ? ` · ${member.city}` : ''}
                        </p>
                      </div>
                    </div>

                    <ArrowUpRight className="w-3.5 h-3.5 text-[#A19A8E] group-hover:text-[#1E4D3B] transition-colors shrink-0 mt-1" />
                  </div>

                  {/* Writing Motto */}
                  {member.motto && (
                    <p className="mt-3.5 font-serif text-[13px] italic text-[#3F3B35] leading-[1.75] line-clamp-2">
                      “{member.motto}”
                    </p>
                  )}

                  {/* Short Bio */}
                  {member.bio && (
                    <p className="mt-2 text-xs text-[#746E64] leading-relaxed line-clamp-2">
                      {member.bio}
                    </p>
                  )}
                </div>

                {/* Unboxed Public Activity Metadata */}
                <div className="mt-4 pt-3 border-t border-[#E6E1D7]/80 flex items-center justify-between gap-2 text-[11px] text-[#857F75]">
                  <span className="truncate">
                    {(member.primaryGenres?.length ? member.primaryGenres : [member.primaryGenre]).join(' · ')}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {stats?.revealedWorks.length ?? 0} 篇 · {stats?.revealedReviewsCount ?? 0} 评
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Member Detail Profile Modal */}
      {inspectingMember && inspectingStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141311]/55 backdrop-blur-[3px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-modal-title"
          onClick={() => setInspectingMemberId(null)}
        >
          <div
            className="bg-[#FAF8F4] border border-[#E3DED4] rounded-sm w-full max-w-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 bg-white border-b border-[#E5E0D6] flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <AuthorAvatar
                  penName={inspectingMember.penName}
                  avatarPreset={inspectingMember.avatarPreset}
                  avatarUrl={inspectingMember.avatarUrl}
                  size="lg"
                />
                <div>
                  <h3
                    id="member-modal-title"
                    className="font-serif text-2xl font-semibold text-[#1C1B19]"
                  >
                    {inspectingMember.penName}
                  </h3>
                  <p className="text-xs text-[#6C6860] mt-1">
                    {inspectingMember.role}
                    {inspectingMember.city ? ` · ${inspectingMember.city}` : ''} · 常写{' '}
                    {(inspectingMember.primaryGenres?.length
                      ? inspectingMember.primaryGenres
                      : [inspectingMember.primaryGenre]
                    ).join(' / ')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInspectingMemberId(null)}
                aria-label="关闭成员档案"
                className="p-1.5 text-[#6C6860] hover:text-[#1C1B19] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div>
                {inspectingMember.motto && (
                  <p className="font-serif text-sm italic text-[#2C2925]">
                    “{inspectingMember.motto}”
                  </p>
                )}
                {inspectingMember.bio && (
                  <p className="mt-2.5 text-sm text-[#545049] leading-relaxed">
                    {inspectingMember.bio}
                  </p>
                )}
                <p className="mt-2 text-xs font-mono tabular-nums text-[#8A857C]">
                  加入纸间：{inspectingMember.joinedDate}
                </p>
              </div>

              {/* Public Metrics Row */}
              <div className="grid grid-cols-3 border border-[#E5E0D6] bg-white rounded-sm divide-x divide-[#E5E0D6] text-center">
                <div className="py-3 px-2">
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1B19]">
                    {inspectingStats.revealedWorks.length}
                  </p>
                  <p className="text-[11px] text-[#7D7870] mt-0.5">已揭晓作品</p>
                </div>
                <div className="py-3 px-2">
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1B19]">
                    {inspectingStats.revealedReviewsCount}
                  </p>
                  <p className="text-[11px] text-[#7D7870] mt-0.5">已公开评议</p>
                </div>
                <div className="py-3 px-2">
                  <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1B19]">
                    {inspectingStats.revealedHighlightsCount}
                  </p>
                  <p className="text-[11px] text-[#7D7870] mt-0.5">已公开划线</p>
                </div>
              </div>

              {/* Revealed Works List */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <h4 className="text-xs font-medium text-[#5C5851]">已公开署名作品</h4>
                  <span className="text-[11px] text-[#8A857C]">盲评期作品自动隐藏</span>
                </div>

                {inspectingStats.revealedWorks.length === 0 ? (
                  <p className="p-4 rounded-sm border border-[#E5E0D6] bg-white text-xs text-[#7D7870]">
                    暂无已揭晓期次的公开作品（若该成员在本期盲评中有投稿，将在互评揭晓后自动展示）。
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFECE6] border border-[#E5E0D6] bg-white rounded-sm">
                    {inspectingStats.revealedWorks.map((w) => {
                      const round = rounds.find((r) => r.id === w.roundId);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setInspectingMemberId(null);
                            onOpenWork(w.id);
                          }}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[#FAF9F7] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="font-serif text-sm font-medium text-[#1C1B19] truncate">
                              《{w.title}》
                            </p>
                            <p className="text-[11px] text-[#7D7870] mt-0.5">
                              {w.genre} · 第 {round?.issueNumber ?? '—'} 期 ·{' '}
                              {countChineseWords(w.paragraphs)} 字
                            </p>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-[#8A857C] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Account Action CTA */}
              <div className="pt-2 flex items-center justify-between gap-3">
                {inspectingMember.id === currentMember?.id ? (
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E4D3B]">
                      <Check className="w-4 h-4" />
                      当前已登录此作者账号
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingMemberId(null);
                        onOpenAuth('profile');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#1E4D3B] text-[#1E4D3B] text-xs font-medium hover:bg-[#1E4D3B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3" />
                      编辑我的名片
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setInspectingMemberId(null);
                      onOpenAuth('login');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#1E4D3B] text-white text-xs font-medium hover:bg-[#173D2E] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    登录 / 切换作者账号
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setInspectingMemberId(null)}
                  className="px-3 py-1.5 text-xs text-[#6C6860] hover:text-[#1C1B19] cursor-pointer"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
