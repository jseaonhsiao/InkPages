export function countChineseWords(paragraphs: string[]): number {
  const joined = paragraphs.join('');
  return joined.replace(/\s+/g, '').length;
}

export function estimateReadMinutes(paragraphs: string[]): number {
  const chars = countChineseWords(paragraphs);
  return Math.max(1, Math.ceil(chars / 380));
}
