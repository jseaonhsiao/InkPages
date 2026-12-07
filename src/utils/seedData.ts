import type { CoverDesign, Genre, RecommendationCategory } from '../types.ts';

/**
 * Curated starter literary issue (9 documents total <= 10 limit) seeded ONLY on explicit user action
 * when the cloud Firestore library is freshly provisioned and empty.
 */
export interface StarterRoundSeed {
  id: string;
  issueNumber: number;
  title: string;
  themePrompt: string;
  status: 'blind' | 'revealed';
  startDate: string;
  deadline: string;
  revealedAt: string;
  requiredReviewsPerWork: number;
  heroImage: string;
}

export interface StarterWorkSeed {
  id: string;
  roundId: string;
  anonymousCode: string;
  title: string;
  subtitle: string;
  genre: Genre;
  submittedAt: string;
  coverCaption: string;
  coverDesign: CoverDesign;
  authorNote: string;
  paragraphs: string[];
  tags: string[];
}

export interface StarterReviewSeed {
  id: string;
  workId: string;
  createdAtText: string;
  overallComment: string;
  interviewQuestion: string;
  endorsedTags: string[];
}

export interface StarterRecommendationSeed {
  id: string;
  category: RecommendationCategory;
  title: string;
  creator: string;
  reason: string;
  workId: string;
  createdAtText: string;
}

export const STARTER_ROUNDS: StarterRoundSeed[] = [
  {
    id: 'round-issue-01',
    issueNumber: 1,
    title: '第一期经典示范互评',
    themePrompt: '涵盖短篇小说、剧本片段、现代诗与非虚构四类体裁，供新成员体验划线批注与文学评议。',
    status: 'blind',
    startDate: '2026-12-01',
    deadline: '2026-12-31',
    revealedAt: '',
    requiredReviewsPerWork: 2,
    heroImage: '',
  },
];

export const STARTER_WORKS: StarterWorkSeed[] = [
  {
    id: 'work-starter-01',
    roundId: 'round-issue-01',
    anonymousCode: '甲',
    title: '黄色墙纸',
    subtitle: '夏洛特·珀金斯·吉尔曼 · 经典短篇选读（示例）',
    genre: '短篇小说',
    submittedAt: '2026-12-01',
    coverCaption: '硫磺暗黄与窗格线条 · 典藏装帧',
    coverDesign: {
      mode: 'ai-plate',
      paletteBg: '#F4EFE2',
      paletteAccent: '#8A6D2F',
      paletteInk: '#1D1B17',
      motif: 'lines',
      epigraph: '那花纹像一团失控的逻辑，只在斜照的日光里露出第二层轮廓。',
    },
    authorNote:
      '【示例选读】节译自夏洛特·珀金斯·吉尔曼 1892 年公版名作《The Yellow Wallpaper》开篇，供小组体验第一人称日记体与心理空间书写。',
    paragraphs: [
      '像约翰和我这样平凡的人，能在整个夏天租下这样一座殖民地风格的老宅，实在难得。它是一座世代相传的庄园，甚至可以说是一栋闹鬼的屋子——那样的浪漫气味几乎好得不真实，不过如果真是如此，未免又太奢求命运了。',
      '可我还是忍不住要说，这房子里有些地方不太对劲。约翰笑话我，但结婚以后，丈夫总免不了这样笑话妻子。约翰极其讲求实际，对信仰毫无耐心，对迷信深恶痛绝，凡是摸不着、看不见、算不出数目的东西，他都公开嗤之以鼻。他是一位德高望重的医生——或许正因如此，我的病才迟迟不见好转。',
      '我们住进了顶楼那间宽敞通风的大屋子，四面开窗，原本大约是育儿室，后来又作过练功房，因为窗子上装了铁栅栏，墙上还钉着铁环。然而我最受不了的，是满墙的墙纸。那是一种令人发闷的、近乎发霉的硫磺黄，在日晒最烈的地方褪得发灰，在角落里又泛着暗沉的橘色。',
      '它的花纹笨拙而肆意，违背了一切构图的章法：你刚沿着一条迟疑的曲线追过去，它就猛地折断，自杀般地一头栽进荒唐的直角里。白天看它已经足够让人烦躁，可等到月光斜斜落进来，那层外表的花纹便像铁栅栏一样立起来，背后仿佛有个模糊的身影在轻轻摇晃。',
    ],
    tags: ['心理暗流', '意象克制', '结构实验'],
  },
  {
    id: 'work-starter-02',
    roundId: 'round-issue-01',
    anonymousCode: '乙',
    title: '而我们终将永不分离',
    subtitle: '约恩·福瑟 · 极简戏剧文体研读（示例）',
    genre: '剧本片段',
    submittedAt: '2026-12-02',
    coverCaption: '冷雨青灰与门廊停顿 · 典藏装帧',
    coverDesign: {
      mode: 'ai-plate',
      paletteBg: '#EDF0F2',
      paletteAccent: '#394D5C',
      paletteInk: '#1A1E22',
      motif: 'arch',
      epigraph: '门没有锁，海风替房间数着那些没有说出口的停顿。',
    },
    authorNote:
      '【文体研读示例】致敬约恩·福瑟同名剧作的极简对白与静默节奏，供小组探讨“重复台词”与“停顿”如何在剧本中构筑悬置的时间感。',
    paragraphs: [
      '【地点】一间朝向港湾的安静客厅。窗边摆着一张旧木桌，两把椅子。天色将暗未暗。\n【人物】她，站在窗前；他，站在门边，手里仍提着一只不重的旧箱子。',
      '她：你回来了。\n（停顿）\n她：我以为你不会再回来。\n他：我说了我会回来。\n她：你每次都这样说。\n（短暂的停顿）\n她：可是刚才天黑下来的时候，我想，这一次也许不一样了。',
      '他：外面起风了。\n她：我知道。\n他：海边的灯都亮起来了，一盏接一盏，像从前一样。\n她：你把箱子放下吧。\n（他没有动，看着地板）\n他：如果我放下，是不是就意味着我从来没有走过？',
      '她：你走过了。这间屋子记得你关门时的声音。\n（长停顿。窗外传来远处渡轮低沉的汽笛）\n她：但我们说过，无论走到哪里——\n他：是的。\n她：无论隔着多长的安静，我们终将永不分离。\n（灯没有开，两人仍在原地，暮色缓缓漫过桌面。）',
    ],
    tags: ['诗性留白', '语言质感', '人物立体'],
  },
  {
    id: 'work-starter-03',
    roundId: 'round-issue-01',
    anonymousCode: '丙',
    title: '荒原',
    subtitle: 'T.S. 艾略特 · 《死者葬仪》经典开篇选读（示例）',
    genre: '现代诗',
    submittedAt: '2026-12-03',
    coverCaption: '焦土赭褐与寒雨微痕 · 典藏装帧',
    coverDesign: {
      mode: 'ai-plate',
      paletteBg: '#F2EEE7',
      paletteAccent: '#6B4C35',
      paletteInk: '#1B1916',
      motif: 'rain',
      epigraph: '四月是最残忍的季节，将记忆与欲望搅在一起。',
    },
    authorNote:
      '【示例选读】节译自 T.S. 艾略特 1922 年公版长诗《The Waste Land》首章开篇，供小组细读现代主义诗歌的意象并置与声部切换。',
    paragraphs: [
      '四月是最残忍的季节，从死去的\n土地里哺育出丁香，把记忆和欲望\n搅在一起，又用春雨\n惊醒迟钝的草根。\n冬天反而让我们暖和，用健忘的雪\n覆盖大地，拿干枯的块茎\n维系一点微弱的生机。',
      '夏天来得出其不意，越过施塔恩贝格湖\n带来一阵骤雨；我们在柱廊下停步，\n接着走进阳光，步入王宫花园，\n喝着咖啡，聊了整整一个钟头。\n我并非立陶宛人，我来自真正的德国。',
      '什么是扎下根的，什么枝桠\n能从这片乱石堆里长出来？人子啊，\n你说不出，也猜不透，因为你只认识\n一堆破碎的意象——烈日炙烤着那里，\n枯树给不出荫庇，蟋蟀带不来慰藉，\n干裂的石头间听不见流水声。',
      '只有这块红岩下还存着阴影，\n（走进这块红岩的阴影里吧，）\n我将让你看一样不同的东西：\n它既不是早晨追随在你身后的影子，\n也不是傍晚迎面走来的影子；\n我要在一把尘土里，让你看见恐惧。',
    ],
    tags: ['意象克制', '结构实验', '结尾余韵'],
  },
  {
    id: 'work-starter-04',
    roundId: 'round-issue-01',
    anonymousCode: '丁',
    title: '孤独的人类之声',
    subtitle: '斯维特兰娜·阿列克谢耶维奇 · 口述史非虚构研读（示例）',
    genre: '非虚构',
    submittedAt: '2026-12-04',
    coverCaption: '冷雾石青与手记留白 · 典藏装帧',
    coverDesign: {
      mode: 'ai-plate',
      paletteBg: '#ECEFEA',
      paletteAccent: '#1E4D3B',
      paletteInk: '#191B19',
      motif: 'hills',
      epigraph: '宏大的历史翻过去之后，留下来的是普通人餐桌旁的一声叹息。',
    },
    authorNote:
      '【文体研读示例】致敬阿列克谢耶维奇“复调口述史”的纪实写作方法，展示如何通过克制的倾听、生活细节与停顿呈现个体记忆。',
    paragraphs: [
      '我不知道该从哪一天讲起。书本上都写着那个确切的夜晚，写着钟表停在几点几分，可对住在河岸那排五层红砖楼里的人来说，一开始什么声音也没有。窗台上的天竺葵照常开着，楼下晒衣服的铁丝在风里轻轻晃。',
      '那天清晨我还去院子里买了一篮刚摘的樱桃，卖樱桃的老太太拿旧报纸卷成一个尖角纸筒。后来人们才告诉我们，空气里有什么东西变了，看不见，也闻不着——可你很难相信，一场改变一生的事，竟然连一点烟味都没有。',
      '撤离的大巴停在广场上时，通知只说离开三天。所以我只带了一件薄外套、两双孩子的袜子，还有压在玻璃板下的那张黑白全家福。出门前我甚至顺手把阳台窗关紧了，怕晚上落雨把地板打湿。那扇窗后来再也没有人回去推开过。',
      '现在每次有人来采访，总爱问我“你当时害怕吗”。其实比起害怕，更多的是陌生——你熟悉的词语突然都不够用了。我们能留给后来人的，大概不是什么宏大的道理，只是记住那天早晨樱桃的甜味，和每个人曾经真切活过的声音。',
    ],
    tags: ['非虚构现场', '细节白描', '城市记忆'],
  },
];

export const STARTER_REVIEWS: StarterReviewSeed[] = [
  {
    id: 'review-starter-01',
    workId: 'work-starter-01',
    createdAtText: '2026-12-04 14:20',
    overallComment:
      '从“理性丈夫”与“发霉硫磺黄墙纸”的对立切入，压抑感几乎不需要任何直白宣泄就已经成立。最后一句月光下花纹立成铁栅栏的意象转折，将室内空间彻底心理化。',
    interviewQuestion:
      '文中刻意保留了叙述者温和、甚至略带顺从的语调，这种“不可靠又极其克制”的叙述声音，你是如何在节奏上拿捏分寸的？',
    endorsedTags: ['心理暗流', '意象克制'],
  },
  {
    id: 'review-starter-02',
    workId: 'work-starter-03',
    createdAtText: '2026-12-04 16:40',
    overallComment:
      '开篇颠覆“春天象征新生”的传统抒情惯性，短短几行就在季节、记忆与荒芜之间拉出巨大的张力。末尾“一把尘土里的恐惧”收束得极其冷峻。',
    interviewQuestion:
      '诗歌中段突然切入日常对话与城市咖啡馆片段，与前后启示录式的语调形成强烈拼贴感，你更看重声部的断裂还是内在韵律的呼应？',
    endorsedTags: ['结构实验', '结尾余韵'],
  },
];

export const STARTER_RECOMMENDATIONS: StarterRecommendationSeed[] = [
  {
    id: 'rec-starter-01',
    category: '书籍',
    title: '《一间只属于自己的房间》',
    creator: '弗吉尼亚·伍尔夫',
    reason:
      '读完《黄色墙纸》很自然想到伍尔夫这本讲演录：一间带锁的房间如何从困住女性的空间，转变为独立书写的起点。',
    workId: 'work-starter-01',
    createdAtText: '2026-12-04 15:10',
  },
  {
    id: 'rec-starter-02',
    category: '音乐',
    title: '《async》',
    creator: '坂本龙一',
    reason:
      '推荐配合《而我们终将永不分离》一起聆听——极简的钢琴单音与大量留白呼吸，和福瑟式的舞台静默格外契合。',
    workId: 'work-starter-02',
    createdAtText: '2026-12-04 17:05',
  },
];
