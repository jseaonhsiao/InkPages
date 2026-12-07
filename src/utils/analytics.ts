import {
  CraftScores,
  CritiqueRound,
  Genre,
  Highlight,
  LiteraryWork,
  PeerReview,
} from '../types';
import { countChineseWords } from './anonymity';

export interface WorkMetrics {
  work: LiteraryWork;
  round: CritiqueRound | undefined;
  wordCount: number;
  highlightCount: number;
  annotationCount: number;
  reviewCount: number;
  scoredReviewCount: number;
  totalLikes: number;
  paragraphLikesCount: number;
  averageScores: CraftScores;
  compositeScore: number; // 0 if no numeric scores yet
  highlightDensity: number;
  allTags: string[];
  isHighQuality: boolean;
}

export function computeWorkMetrics(
  work: LiteraryWork,
  rounds: CritiqueRound[],
  highlights: Highlight[],
  reviews: PeerReview[]
): WorkMetrics {
  const round = rounds.find((r) => r.id === work.roundId);
  const workHighlights = highlights.filter((h) => h.workId === work.id);
  const workReviews = reviews.filter((r) => r.workId === work.id);
  const scoredReviews = workReviews.filter(
    (r): r is PeerReview & { scores: CraftScores } => Boolean(r.scores)
  );
  const wordCount = countChineseWords(work.paragraphs);

  const annotationCount = workHighlights.filter((h) => Boolean(h.note && h.note.trim())).length;
  const paragraphLikesCount = Object.values(work.paragraphLikes).reduce(
    (sum, item) => sum + item.count,
    0
  );
  const highlightLikesCount = workHighlights.reduce((sum, h) => sum + h.likesCount, 0);
  const totalLikes = work.likesCount + paragraphLikesCount + highlightLikesCount;

  const averageScores: CraftScores =
    scoredReviews.length > 0
      ? {
          language: Number(
            (
              scoredReviews.reduce((s, r) => s + r.scores.language, 0) / scoredReviews.length
            ).toFixed(2)
          ),
          structure: Number(
            (
              scoredReviews.reduce((s, r) => s + r.scores.structure, 0) / scoredReviews.length
            ).toFixed(2)
          ),
          emotion: Number(
            (
              scoredReviews.reduce((s, r) => s + r.scores.emotion, 0) / scoredReviews.length
            ).toFixed(2)
          ),
          depth: Number(
            (
              scoredReviews.reduce((s, r) => s + r.scores.depth, 0) / scoredReviews.length
            ).toFixed(2)
          ),
        }
      : { language: 0, structure: 0, emotion: 0, depth: 0 };

  const rawAvg =
    scoredReviews.length > 0
      ? (averageScores.language +
          averageScores.structure +
          averageScores.emotion +
          averageScores.depth) /
        4
      : 0;

  const compositeScore = Number(rawAvg.toFixed(2));
  const highlightDensity =
    wordCount > 0 ? Number(((workHighlights.length / wordCount) * 500).toFixed(1)) : 0;

  const tagSet = new Set<string>(work.tags);
  workReviews.forEach((r) => r.endorsedTags.forEach((t) => tagSet.add(t)));
  const allTags = Array.from(tagSet);

  // High-quality discovery works for BOTH scored pieces (>=4.5) and deeply discussed non-scored literary pieces
  const isHighQuality =
    compositeScore >= 4.5 ||
    (workReviews.length >= 1 && workHighlights.length >= 2 && totalLikes >= 5);

  return {
    work,
    round,
    wordCount,
    highlightCount: workHighlights.length,
    annotationCount,
    reviewCount: workReviews.length,
    scoredReviewCount: scoredReviews.length,
    totalLikes,
    paragraphLikesCount,
    averageScores,
    compositeScore,
    highlightDensity,
    allTags,
    isHighQuality,
  };
}

export function computeGenreDistribution(metricsList: WorkMetrics[]): Array<{
  genre: Genre;
  count: number;
  avgScore: number;
  totalAnnotations: number;
  totalHighlights: number;
}> {
  const genres: Genre[] = ['短篇小说', '散文随笔', '现代诗', '非虚构', '剧本片段'];
  return genres.map((genre) => {
    const items = metricsList.filter((m) => m.work.genre === genre);
    const rated = items.filter((m) => m.scoredReviewCount > 0);
    const avgScore =
      rated.length > 0
        ? Number((rated.reduce((s, i) => s + i.compositeScore, 0) / rated.length).toFixed(2))
        : 0;
    return {
      genre,
      count: items.length,
      avgScore,
      totalAnnotations: items.reduce((s, i) => s + i.annotationCount, 0),
      totalHighlights: items.reduce((s, i) => s + i.highlightCount, 0),
    };
  });
}

export function computeRoundProgress(
  round: CritiqueRound,
  works: LiteraryWork[],
  reviews: PeerReview[]
): {
  worksCount: number;
  completedReviews: number;
  targetReviews: number;
  percentage: number;
  isReadyToReveal: boolean;
} {
  const roundWorks = works.filter((w) => w.roundId === round.id);
  const workIds = new Set(roundWorks.map((w) => w.id));
  const roundReviews = reviews.filter((r) => workIds.has(r.workId));
  const targetReviews = Math.max(1, roundWorks.length * round.requiredReviewsPerWork);
  const cappedCompleted = roundWorks.reduce((sum, w) => {
    const count = roundReviews.filter((r) => r.workId === w.id).length;
    return sum + Math.min(count, round.requiredReviewsPerWork);
  }, 0);
  const percentage = Math.min(100, Math.round((cappedCompleted / targetReviews) * 100));

  return {
    worksCount: roundWorks.length,
    completedReviews: roundReviews.length,
    targetReviews,
    percentage,
    isReadyToReveal: percentage >= 100,
  };
}
