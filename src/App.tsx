/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, Feather, Loader2, LogIn, RefreshCw, Sparkles } from 'lucide-react';
import type {
  AvatarPreset,
  CraftScores,
  Genre,
  HighlightColor,
  LiteraryCritiqueDimensions,
  LiteraryWork,
  NoteType,
  RecommendationCategory,
  SourceFileMeta,
  WorkshopBootstrapData,
} from './types';
import { workshopApi } from './utils/api';
import { IssueHomeView } from './components/IssueHomeView';
import { ReaderView } from './components/ReaderView';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { WorkshopRoundsView } from './components/WorkshopRoundsView';
import { RecommendationsView } from './components/RecommendationsView';
import { SubmitWorkModal } from './components/SubmitWorkModal';
import { MembersDirectory } from './components/MembersDirectory';
import { AuthModal } from './components/AuthModal';
import { AuthorAvatar } from './components/AuthorAvatar';

type ActiveTab = 'current' | 'archive' | 'recommendations' | 'analytics' | 'rounds';

export default function App() {
  const [data, setData] = useState<WorkshopBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('current');
  const [activeWorkId, setActiveWorkId] = useState<string | null>(null);

  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    mode: 'login' | 'register' | 'profile';
  }>({ open: false, mode: 'login' });

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [editingWork, setEditingWork] = useState<LiteraryWork | null>(null);
  const [pendingActionAfterAuth, setPendingActionAfterAuth] = useState<'submit' | 'seed' | null>(
    null
  );

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const payload = await workshopApi.bootstrap();
      setData(payload);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '无法连接 InkPages 云端文库');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const currentMember = data?.currentMember ?? null;

  const activeWork = useMemo(
    () => (data && activeWorkId ? data.works.find((w) => w.id === activeWorkId) ?? null : null),
    [data, activeWorkId]
  );

  const activeWorkRound = useMemo(
    () =>
      data && activeWork
        ? data.rounds.find((r) => r.id === activeWork.roundId)
        : undefined,
    [data, activeWork]
  );

  const openAuthModal = useCallback((mode: 'login' | 'register' | 'profile') => {
    setAuthModalState({ open: true, mode });
  }, []);

  const handleSeedStarterIssue = useCallback(async () => {
    if (!currentMember) {
      setPendingActionAfterAuth('seed');
      openAuthModal('register');
      return;
    }
    setSeeding(true);
    try {
      const next = await workshopApi.seedStarter();
      setData(next);
      showToast('已载入 4 篇经典示例文稿（《黄色墙纸》《而我们终将永不分离》《荒原》《孤独的人类之声》）');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '载入示例文稿失败');
    } finally {
      setSeeding(false);
    }
  }, [currentMember, openAuthModal, showToast]);

  const handleOpenSubmit = () => {
    if (!currentMember) {
      setPendingActionAfterAuth('submit');
      openAuthModal('register');
      return;
    }
    setEditingWork(null);
    setSubmitModalOpen(true);
  };

  const handleOpenEditOwnWork = (work: LiteraryWork) => {
    if (!currentMember || !work.isOwnWork) {
      openAuthModal('login');
      return;
    }
    setEditingWork(work);
    setSubmitModalOpen(true);
  };

  const completePendingAfterAuth = async (isAuthenticated: boolean) => {
    if (!isAuthenticated) return;
    if (pendingActionAfterAuth === 'submit') {
      setPendingActionAfterAuth(null);
      setEditingWork(null);
      setSubmitModalOpen(true);
    } else if (pendingActionAfterAuth === 'seed') {
      setPendingActionAfterAuth(null);
      setSeeding(true);
      try {
        const seeded = await workshopApi.seedStarter();
        setData(seeded);
        showToast('已载入 4 篇经典示例文稿（《黄色墙纸》《而我们终将永不分离》《荒原》《孤独的人类之声》）');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '载入示例文稿失败');
      } finally {
        setSeeding(false);
      }
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    const next = await workshopApi.login({ email, password });
    setData(next);
    showToast(`欢迎回到纸间 · InkPages，${next.currentMember?.penName ?? ''}`);
    await completePendingAfterAuth(Boolean(next.currentMember));
  };

  const handleEmailRegister = async (payload: {
    email: string;
    password: string;
    penName: string;
    primaryGenres: Genre[];
    inviteCode: string;
  }) => {
    const next = await workshopApi.register(payload);
    setData(next);
    showToast(`欢迎加入纸间 · InkPages，${next.currentMember?.penName ?? payload.penName}`);
    await completePendingAfterAuth(Boolean(next.currentMember));
  };

  const handleUpdateProfile = async (payload: {
    penName?: string;
    avatarPreset?: AvatarPreset;
    avatarUrl?: string | null;
    motto?: string;
    primaryGenres?: Genre[];
    city?: string;
  }) => {
    const next = await workshopApi.updateProfile(payload);
    setData(next);
    showToast('已保存你的作者名片与头像');
  };

  const handleLogout = async () => {
    const next = await workshopApi.logout();
    setData(next);
    setEditingWork(null);
    setSubmitModalOpen(false);
    showToast('已退出登录，当前为访客阅读视角');
  };

  const handleSubmitNewWork = async (payload: {
    roundId: string;
    title?: string;
    subtitle?: string;
    genre?: Genre;
    authorNote?: string;
    sourceFile?: SourceFileMeta;
    paragraphs: string[];
    tags: string[];
    autoCover: boolean;
  }) => {
    const result = await workshopApi.submitWork(payload);
    setData(result.data);
    setSubmitModalOpen(false);
    setActiveWorkId(result.workId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(
      result.usedAiCover
        ? '作品已匿名发布至云端，AI 已根据正文配制极简书封'
        : '作品已匿名发布至云端（已启用纯题目书封）'
    );
  };

  const handleSaveEditWork = async (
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
  ) => {
    const next = await workshopApi.updateWork(workId, payload);
    setData(next);
    setSubmitModalOpen(false);
    setEditingWork(null);
    showToast('作品修订已持久同步至云端');
  };

  const handleRegenerateCover = async (workId: string) => {
    const result = await workshopApi.regenerateCover(workId);
    setData(result.data);
    showToast(
      result.usedAi
        ? 'AI 已根据最新正文重新配制极简书封'
        : 'AI 封面暂不可用，已切换为纯题目书封'
    );
  };

  const handleToggleWorkLike = async (workId: string) => {
    if (!currentMember) {
      openAuthModal('login');
      return;
    }
    try {
      const next = await workshopApi.toggleWorkLike(workId);
      setData(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleToggleParagraphLike = async (workId: string, paragraphIndex: number) => {
    if (!currentMember) {
      openAuthModal('login');
      return;
    }
    try {
      const next = await workshopApi.toggleParagraphLike(workId, paragraphIndex);
      setData(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleAddHighlight = async (payload: {
    workId: string;
    paragraphIndex: number;
    startOffset: number;
    endOffset: number;
    selectedText: string;
    color: HighlightColor;
    noteType?: NoteType;
    note?: string;
  }) => {
    const next = await workshopApi.addHighlight(payload);
    setData(next);
    showToast(payload.note ? '已保存划线与批注' : '已保存划线');
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    const next = await workshopApi.deleteHighlight(highlightId);
    setData(next);
    showToast('已删除该条划线');
  };

  const handleToggleHighlightLike = async (highlightId: string) => {
    if (!currentMember) {
      openAuthModal('login');
      return;
    }
    const next = await workshopApi.toggleHighlightLike(highlightId);
    setData(next);
  };

  const handleAddHighlightReply = async (highlightId: string, content: string) => {
    const next = await workshopApi.addHighlightReply(highlightId, content);
    setData(next);
  };

  const handleAddPeerReview = async (payload: {
    workId: string;
    overallComment: string;
    interviewQuestion?: string;
    dimensions?: LiteraryCritiqueDimensions;
    scores?: CraftScores | null;
    endorsedTags: string[];
  }) => {
    const next = await workshopApi.addPeerReview(payload);
    setData(next);
    showToast('评议对谈已发布并持久保存');
  };

  const handleAddReviewReply = async (reviewId: string, content: string) => {
    const next = await workshopApi.addReviewReply(reviewId, content);
    setData(next);
    showToast('已发布对谈回应');
  };

  const handleAddRecommendation = async (payload: {
    category: RecommendationCategory;
    title: string;
    creator?: string;
    reason: string;
    workId?: string;
  }) => {
    const next = await workshopApi.addRecommendation(payload);
    setData(next);
    showToast(`已发布作品推荐《${payload.title.replace(/^《|》$/g, '')}》`);
  };

  const handleDeleteRecommendation = async (id: string) => {
    const next = await workshopApi.deleteRecommendation(id);
    setData(next);
    showToast('已删除该条作品推荐');
  };

  const handleToggleRecommendationLike = async (id: string) => {
    if (!currentMember) {
      openAuthModal('login');
      return;
    }
    const next = await workshopApi.toggleRecommendationLike(id);
    setData(next);
  };

  const handleToggleRoundReveal = async (roundId: string) => {
    try {
      const next = await workshopApi.toggleRoundReveal(roundId);
      setData(next);
      const updated = next.rounds.find((r) => r.id === roundId);
      if (updated) {
        showToast(
          updated.status === 'revealed'
            ? `第 ${updated.issueNumber} 期已揭晓全部作者与评议人署名`
            : `第 ${updated.issueNumber} 期已切回双盲匿名状态`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleCreateRound = async (title: string, themePrompt: string, deadline: string) => {
    const next = await workshopApi.createRound({ title, themePrompt, deadline });
    setData(next);
    showToast('已开启新一期自由盲评');
  };

  const handleOpenWork = (workId: string) => {
    setActiveWorkId(workId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (tab: ActiveTab) => {
    setActiveWorkId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'current', label: '本期文稿' },
    { id: 'archive', label: '文库精选' },
    { id: 'analytics', label: '反馈看板' },
    { id: 'recommendations', label: '作品推荐' },
    { id: 'rounds', label: '互助规约' },
  ];

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#F9F7F2] text-[#181715] flex flex-col items-center justify-center px-6">
        <Loader2 className="w-5 h-5 text-[#1E4D3B] animate-spin" />
        <p className="mt-3 font-serif text-sm text-[#746E64]">正在展开纸间 · InkPages 文库……</p>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[#F9F7F2] text-[#181715] flex flex-col items-center justify-center px-6 text-center">
        <AlertCircle className="w-6 h-6 text-[#9F3647]" />
        <h1 className="mt-3 font-serif text-xl font-medium">无法加载文库服务</h1>
        <p className="mt-1.5 text-sm text-[#746E64] max-w-md">{loadError ?? '请稍后重试。'}</p>
        <button
          type="button"
          onClick={() => void loadBootstrap()}
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium hover:bg-[#1E4D3B] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          重新连接
        </button>
      </div>
    );
  }

  const isFreshEmptyLibrary = data.rounds.length === 0 && data.works.length === 0;

  return (
    <div className="min-h-screen bg-[#F9F7F2] text-[#181715] flex flex-col">
      {/* 3-Zone Editorial Masthead Bar (hidden in immersive ReaderView) */}
      {!activeWork && (
        <header className="sticky top-0 z-30 h-16 bg-[#F9F7F2]/94 backdrop-blur-md border-b border-[#E6E1D7]">
          <div className="max-w-[1160px] h-full mx-auto px-6 md:px-10 flex items-center justify-between gap-4">
            {/* Zone 1: Fine-Press Wordmark */}
            <button
              type="button"
              onClick={() => handleNavigate('current')}
              className="flex items-baseline gap-2.5 shrink-0 cursor-pointer text-left"
            >
              <span className="font-serif text-[21px] font-medium tracking-[0.08em] text-[#181715]">
                纸间
              </span>
              <span className="hidden sm:inline text-[11px] font-serif tracking-[0.14em] text-[#8C857A]">
                InkPages
              </span>
            </button>

            {/* Zone 2: Clean Single-Line Editorial Navigation */}
            <nav
              aria-label="主导航"
              className="flex items-center gap-6 md:gap-8 h-full overflow-x-auto no-scrollbar"
            >
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`relative h-full inline-flex items-center text-[13.5px] tracking-wide whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'text-[#181715] font-medium'
                        : 'text-[#746E64] hover:text-[#181715]'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 inset-x-0 h-[1.5px] bg-[#181715]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Author Session & Understated Submit CTA */}
            <div className="flex items-center gap-3.5 shrink-0">
              {currentMember ? (
                <button
                  type="button"
                  onClick={() => openAuthModal('profile')}
                  title="查看或编辑作者名片"
                  className="inline-flex items-center gap-2 py-1 px-1.5 rounded-xs hover:bg-[#EFECE4] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <AuthorAvatar
                    penName={currentMember.penName}
                    avatarPreset={currentMember.avatarPreset}
                    avatarUrl={currentMember.avatarUrl}
                    size="xs"
                  />
                  <span className="hidden md:inline text-xs text-[#3F3C37] max-w-[84px] truncate">
                    {currentMember.penName}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#59544C] hover:text-[#181715] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>登录</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenSubmit}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium tracking-wide hover:bg-[#1E4D3B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Feather className="w-3 h-3" strokeWidth={1.75} />
                投稿
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main View Content */}
      <main className="flex-1">
        {/* Fresh Library Onboarding Banner */}
        {!activeWork &&
          isFreshEmptyLibrary &&
          (activeTab === 'current' || activeTab === 'archive') && (
            <section className="max-w-[1120px] mx-auto px-6 md:px-10 pt-10">
              <div className="border border-[#DFD9CE] bg-white px-7 py-8 md:px-10 md:py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="text-[11px] font-serif uppercase tracking-[0.22em] text-[#1E4D3B]">
                    InkPages · ISSUE 01
                  </p>
                  <h2 className="font-serif text-2xl font-medium text-[#181715]">
                    欢迎启用纸间 · InkPages 写作互助刊物
                  </h2>
                  <p className="text-sm leading-relaxed text-[#655F56]">
                    支持 QQ / 163 / Outlook 等任意邮箱直接注册，所有来稿、划线批注与文学评议均持久留存于 Cloudflare D1 数据库。你可以直接投出第一篇真实作品，或一键载入 4 篇经典示例文稿。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenSubmit}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xs bg-[#181715] text-[#F9F7F2] text-xs font-medium hover:bg-[#1E4D3B] transition-colors cursor-pointer"
                  >
                    <Feather className="w-3.5 h-3.5" />
                    投出第一篇作品
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSeedStarterIssue()}
                    disabled={seeding}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xs border border-[#CFC8BC] bg-[#FAF8F4] text-[#2C2A26] text-xs font-medium hover:border-[#1E4D3B] hover:text-[#1E4D3B] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {seeding ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {seeding ? '正在载入示例……' : '载入经典示例文稿（4篇）'}
                  </button>
                </div>
              </div>
            </section>
          )}

        {activeWork ? (
          <ReaderView
            work={activeWork}
            round={activeWorkRound}
            currentMember={currentMember}
            allTags={data.allTags}
            highlights={data.highlights.filter((h) => h.workId === activeWork.id)}
            reviews={data.reviews.filter((r) => r.workId === activeWork.id)}
            recommendations={data.recommendations.filter((r) => r.workId === activeWork.id)}
            onBack={() => {
              setActiveWorkId(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRequireAuth={() => openAuthModal('login')}
            onEditOwnWork={handleOpenEditOwnWork}
            onRegenerateCover={handleRegenerateCover}
            onToggleWorkLike={handleToggleWorkLike}
            onToggleParagraphLike={handleToggleParagraphLike}
            onAddHighlight={handleAddHighlight}
            onDeleteHighlight={handleDeleteHighlight}
            onToggleHighlightLike={handleToggleHighlightLike}
            onAddHighlightReply={handleAddHighlightReply}
            onAddPeerReview={handleAddPeerReview}
            onAddReviewReply={handleAddReviewReply}
            onAddRecommendation={handleAddRecommendation}
            onToggleRecommendationLike={handleToggleRecommendationLike}
            onDeleteRecommendation={handleDeleteRecommendation}
          />
        ) : activeTab === 'current' || activeTab === 'archive' ? (
          <IssueHomeView
            mode={activeTab}
            rounds={data.rounds}
            works={data.works}
            highlights={data.highlights}
            reviews={data.reviews}
            onOpenWork={handleOpenWork}
            onEditOwnWork={handleOpenEditOwnWork}
            onGoToRounds={() => handleNavigate('rounds')}
            onGoToAnalytics={() => handleNavigate('analytics')}
          />
        ) : activeTab === 'recommendations' ? (
          <RecommendationsView
            recommendations={data.recommendations}
            works={data.works}
            currentMember={currentMember}
            onRequireAuth={() => openAuthModal('login')}
            onAddRecommendation={handleAddRecommendation}
            onDeleteRecommendation={handleDeleteRecommendation}
            onToggleLike={handleToggleRecommendationLike}
            onOpenWork={handleOpenWork}
          />
        ) : activeTab === 'analytics' ? (
          <AnalyticsDashboard
            works={data.works}
            rounds={data.rounds}
            allTags={data.allTags}
            highlights={data.highlights}
            reviews={data.reviews}
            onOpenWork={handleOpenWork}
          />
        ) : (
          <WorkshopRoundsView
            rounds={data.rounds}
            works={data.works}
            reviews={data.reviews}
            currentMember={currentMember}
            onRequireAuth={() => openAuthModal('login')}
            onToggleRoundReveal={handleToggleRoundReveal}
            onCreateRound={handleCreateRound}
            onOpenWork={handleOpenWork}
          />
        )}
      </main>

      {/* Members Directory & Colophon Footer (shown on non-reader views) */}
      {!activeWork && (
        <>
          <MembersDirectory
            members={data.members}
            rounds={data.rounds}
            works={data.works}
            highlights={data.highlights}
            reviews={data.reviews}
            currentMember={currentMember}
            onOpenAuth={openAuthModal}
            onOpenWork={handleOpenWork}
          />

          <footer className="border-t border-[#E6E1D7] bg-[#F9F7F2]">
            <div className="max-w-[1160px] mx-auto px-6 md:px-10 py-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#857F75]">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="font-serif text-sm font-medium tracking-[0.08em] text-[#181715]">
                  纸间
                </span>
                <span className="font-serif text-xs tracking-[0.12em] text-[#8C857A]">
                  InkPages
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-serif">写作互助刊物</span>
                <span aria-hidden="true">·</span>
                <span>双盲互评 · 划线批注 · 云端留存</span>
              </div>

              <div className="flex items-center gap-4">
                {currentMember ? (
                  <button
                    type="button"
                    onClick={() => openAuthModal('profile')}
                    className="text-[#59544C] hover:text-[#181715] transition-colors cursor-pointer"
                  >
                    已登录：{currentMember.penName}（名片）
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    className="inline-flex items-center gap-1 text-[#1E4D3B] hover:underline underline-offset-4 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    注册加入 InkPages 写作小组
                  </button>
                )}
              </div>
            </div>
          </footer>
        </>
      )}

      {/* Auth / Profile Modal */}
      <AuthModal
        isOpen={authModalState.open}
        initialMode={authModalState.mode}
        currentMember={currentMember}
        onClose={() => {
          setAuthModalState((s) => ({ ...s, open: false }));
          setPendingActionAfterAuth(null);
        }}
        onEmailLogin={handleEmailLogin}
        onEmailRegister={handleEmailRegister}
        onUpdateProfile={handleUpdateProfile}
        onLogout={handleLogout}
      />

      {/* Submit / Self-Edit Manuscript Modal */}
      <SubmitWorkModal
        isOpen={submitModalOpen}
        editingWork={editingWork}
        rounds={data.rounds}
        allTags={data.allTags}
        currentMemberName={currentMember?.penName ?? ''}
        onClose={() => {
          setSubmitModalOpen(false);
          setEditingWork(null);
        }}
        onSubmitNew={handleSubmitNewWork}
        onSaveEdit={handleSaveEditWork}
        onRegenerateCover={handleRegenerateCover}
      />

      {/* Quiet Floating Editorial Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded bg-[#1C1B19] text-[#FAF8F4] text-xs font-medium shadow-lg max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
