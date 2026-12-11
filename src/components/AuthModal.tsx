import React, { useRef, useState } from 'react';
import { Camera, Check, Loader2, LogOut, Mail, ShieldCheck, Trash2, X } from 'lucide-react';
import { ALL_GENRES, AVATAR_PRESETS, AvatarPreset, Genre, Member } from '../types';
import { AuthorAvatar } from './AuthorAvatar';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register' | 'profile';
  currentMember: Member | null;
  onClose: () => void;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (payload: {
    email: string;
    password: string;
    penName: string;
    primaryGenres: Genre[];
    inviteCode: string;
  }) => Promise<void>;
  onUpdateProfile: (payload: {
    penName?: string;
    avatarPreset?: AvatarPreset;
    avatarUrl?: string | null;
    motto?: string;
    primaryGenres?: Genre[];
    city?: string;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

async function compressAvatarFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法处理头像图片');

  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  if (dataUrl.length > 150_000) {
    return canvas.toDataURL('image/jpeg', 0.58);
  }
  return dataUrl;
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  currentMember,
  onClose,
  onEmailLogin,
  onEmailRegister,
  onUpdateProfile,
  onLogout,
}: AuthModalProps) {
  const isProfileView = Boolean(currentMember);

  const [authTab, setAuthTab] = useState<'login' | 'register'>(
    initialMode === 'register' ? 'register' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [penName, setPenName] = useState(currentMember?.penName ?? '');
  const [avatarPreset, setAvatarPreset] = useState<AvatarPreset>(
    currentMember?.avatarPreset ?? 'ink-green'
  );
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(currentMember?.avatarUrl);
  const [motto, setMotto] = useState(currentMember?.motto ?? '');
  const [primaryGenres, setPrimaryGenres] = useState<Genre[]>(
    currentMember?.primaryGenres?.length ? currentMember.primaryGenres : ['短篇小说']
  );
  const [city, setCity] = useState(currentMember?.city ?? '');

  // Sync modal state when opened
  const [lastOpenKey, setLastOpenKey] = useState('');
  const openKey = `${isOpen}-${initialMode}-${currentMember?.id ?? 'guest'}`;
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    setInviteCode('');
    if (isOpen) {
      if (currentMember) {
        setPenName(currentMember.penName);
        setAvatarPreset(currentMember.avatarPreset);
        setAvatarUrl(currentMember.avatarUrl);
        setMotto(currentMember.motto);
        setPrimaryGenres(
          currentMember.primaryGenres?.length
            ? currentMember.primaryGenres
            : [currentMember.primaryGenre]
        );
        setCity(currentMember.city);
      } else {
        setAuthTab(initialMode === 'register' ? 'register' : 'login');
        setPassword('');
        setPenName('');
        setPrimaryGenres(['短篇小说']);
      }
    }
  }

  const togglePrimaryGenre = (genre: Genre) => {
    setPrimaryGenres((prev) =>
      prev.includes(genre)
        ? prev.length > 1
          ? prev.filter((g) => g !== genre)
          : prev
        : [...prev, genre]
    );
  };

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('请选择 PNG、JPG 或 WebP 格式的图片作为头像。');
      return;
    }
    try {
      setErrorMsg(null);
      const dataUrl = await compressAvatarFile(file);
      setAvatarUrl(dataUrl);
    } catch {
      setErrorMsg('图片处理失败，请更换一张图片重试。');
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('请填写电子邮箱与密码。');
      return;
    }
    if (authTab === 'register' && password.length < 6) {
      setErrorMsg('注册密码至少需要 6 位字符。');
      return;
    }
    if (authTab === 'register' && !penName.trim()) {
      setErrorMsg('请填写你的作者笔名。');
      return;
    }

    if (authTab === 'register' && !inviteCode.trim()) {
      setErrorMsg('请输入小组邀请码。');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (authTab === 'register') {
        await onEmailRegister({
          email: cleanEmail,
          password,
          penName: penName.trim(),
          primaryGenres,
          inviteCode: inviteCode.trim(),
        });
      } else {
        await onEmailLogin(cleanEmail, password);
      }
      setPassword('');
      setInviteCode('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '操作失败，请稍后重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!penName.trim()) {
      setErrorMsg('请填写作者笔名。');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onUpdateProfile({
        penName: penName.trim(),
        avatarPreset,
        avatarUrl: avatarUrl ?? null,
        motto: motto.trim(),
        primaryGenres,
        city: city.trim(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存资料失败。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutClick = async () => {
    setSubmitting(true);
    try {
      await onLogout();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141311]/55 backdrop-blur-[3px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F4] border border-[#E3DED4] rounded-sm w-full max-w-md shadow-2xl overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5E0D6] flex items-center justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="font-serif text-xl font-semibold text-[#1A1917]">
              {isProfileView ? '我的作者名片' : '登录纸间 · InkPages'}
            </h2>
            <p className="mt-1 text-xs text-[#6C6860]">
              {isProfileView
                ? '笔名与名片资料持久存储于云端，邮箱地址绝不对外公开'
                : '支持 QQ / 163 / 126 / Outlook / Gmail 等邮箱登录 · 新作者凭邀请码注册'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="p-1.5 text-[#6C6860] hover:text-[#1A1917] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-sm border border-[#9F3647]/35 bg-[#9F3647]/6 text-xs leading-relaxed text-[#882839]">
              {errorMsg}
            </div>
          )}

          {!isProfileView ? (
            /* Signed-out Open Email/Password View (Zero Google/Firebase dependencies) */
            <div className="space-y-5">
              <div className="grid grid-cols-2 p-1 bg-[#EFECE5] rounded-xs text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setInviteCode('');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-xs transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-white text-[#1A1917] font-medium shadow-2xs'
                      : 'text-[#646058] hover:text-[#1A1917]'
                  }`}
                >
                  邮箱登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-xs transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-white text-[#1A1917] font-medium shadow-2xs'
                      : 'text-[#646058] hover:text-[#1A1917]'
                  }`}
                >
                  新作者注册
                </button>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#4B4842] mb-1">
                      作者笔名 *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={penName}
                      onChange={(e) => setPenName(e.target.value)}
                      placeholder="例如：林深、江畔行者"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#4B4842] mb-1">
                    电子邮箱 *（QQ / 163 / 126 / Outlook / Gmail 均可）
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@qq.com 或 name@163.com"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4B4842] mb-1">
                    登录密码 *{authTab === 'register' ? '（至少 6 位）' : ''}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={authTab === 'register' ? 6 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authTab === 'register' ? '设置至少 6 位登录密码' : '输入你的登录密码'}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
                  />
                </div>

                {authTab === 'register' && (
                  <div>
                    <label htmlFor="inkpages-invite-code" className="block text-xs font-medium text-[#4B4842] mb-1">
                      小组邀请码 *
                    </label>
                    <input
                      id="inkpages-invite-code"
                      type="password"
                      required
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={256}
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="请输入发起人提供的邀请码"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-xs focus:outline-none focus:border-[#1E4D3B]"
                    />
                    <p className="mt-1 text-[11px] text-[#857F75]">纸间采用邀请注册制，请联系小组发起人获取邀请码。</p>
                  </div>
                )}

                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#4B4842] mb-1.5">
                      常写体裁（支持多选）
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_GENRES.map((g) => {
                        const active = primaryGenres.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => togglePrimaryGenre(g)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-xs border transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white font-medium'
                                : 'bg-white border-[#DDD8CE] text-[#4B4842] hover:border-[#1E4D3B]/60'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xs bg-[#181715] text-[#F9F7F2] text-sm font-medium hover:bg-[#1E4D3B] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Mail className="w-4 h-4" />
                  )}
                  <span>{authTab === 'register' ? '注册并进入 InkPages' : '登录 InkPages'}</span>
                </button>
              </form>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#857F75]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E4D3B]" />
                <span>无需第三方账号 · 登录后阅读小组作品</span>
              </div>
            </div>
          ) : (
            /* Signed-in Author Profile Editor */
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="flex items-center gap-4">
                <AuthorAvatar
                  penName={penName || '纸'}
                  avatarPreset={avatarPreset}
                  avatarUrl={avatarUrl}
                  size="lg"
                />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm border border-[#D8D2C6] bg-white text-[#3F3C37] hover:border-[#1E4D3B] cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      上传头像
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl(undefined)}
                        className="inline-flex items-center gap-1 text-xs text-[#7D7870] hover:text-[#9F3647] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        恢复印章
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {AVATAR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.label}
                        onClick={() => {
                          setAvatarUrl(undefined);
                          setAvatarPreset(preset.id);
                        }}
                        className={`w-6 h-6 rounded-xs border text-[10px] font-serif flex items-center justify-center cursor-pointer transition-transform ${
                          preset.bgClass
                        } ${preset.textClass} ${
                          !avatarUrl && avatarPreset === preset.id
                            ? 'ring-2 ring-[#1E4D3B] ring-offset-1'
                            : preset.borderClass
                        }`}
                      >
                        {(penName || '纸').slice(0, 1)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B4842] mb-1">
                  作者笔名 *
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={penName}
                  onChange={(e) => setPenName(e.target.value)}
                  placeholder="例如：江畔行者、苏浅"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4B4842] mb-1">
                  个性签名（选填）
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  placeholder="一句写作格言或自我介绍，留空也可以"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B4842] mb-1.5">
                    常写体裁（支持多选）
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_GENRES.map((g) => {
                      const active = primaryGenres.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => togglePrimaryGenre(g)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#1E4D3B] border-[#1E4D3B] text-white font-medium'
                              : 'bg-white border-[#DDD8CE] text-[#4B4842] hover:border-[#1E4D3B]/60'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4B4842] mb-1">
                    所在城市（选填）
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="例如：杭州"
                    className="w-full px-2.5 py-2 text-xs bg-white border border-[#DDD8CE] rounded-sm focus:outline-none focus:border-[#1E4D3B]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleLogoutClick}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 text-xs text-[#882839] hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  退出当前账号
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-sm bg-[#1E4D3B] text-white text-xs font-medium hover:bg-[#163B2D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savedNotice && <Check className="w-3.5 h-3.5" />}
                  {savedNotice ? '已保存' : '保存名片'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
