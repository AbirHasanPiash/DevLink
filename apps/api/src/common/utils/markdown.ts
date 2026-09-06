/**
 * Lightweight markdown helpers used on write.
 *
 * A post's plain-text excerpt and reading time are derived once when it is
 * created or edited and stored on the row, so rendering a feed of 20 cards
 * never parses markdown.
 */

const WORDS_PER_MINUTE = 220;
/** Reading code is slower than reading prose. */
const CODE_LINES_PER_MINUTE = 30;

const FENCED_CODE = /```[\s\S]*?```|~~~[\s\S]*?~~~/g;
const INLINE_CODE = /`([^`]*)`/g;
const IMAGES = /!\[([^\]]*)\]\([^)]*\)/g;
const LINKS = /\[([^\]]*)\]\([^)]*\)/g;
const HTML_TAGS = /<\/?[a-z][^>]*>/gi;
const HEADINGS = /^\s{0,3}#{1,6}\s+/gm;
const BLOCKQUOTES = /^\s{0,3}>\s?/gm;
const LIST_MARKERS = /^\s*(?:[-*+]|\d+\.)\s+/gm;
const HORIZONTAL_RULES = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm;
const EMPHASIS = /(\*\*|__|\*|_|~~)(.*?)\1/g;
const REFERENCE_DEFS = /^\s*\[[^\]]+\]:\s*\S+.*$/gm;

/** Strips markdown syntax, keeping the words a human would read. */
export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(FENCED_CODE, ' ')
    .replace(REFERENCE_DEFS, ' ')
    .replace(IMAGES, '$1')
    .replace(LINKS, '$1')
    .replace(INLINE_CODE, '$1')
    .replace(HTML_TAGS, ' ')
    .replace(HORIZONTAL_RULES, ' ')
    .replace(HEADINGS, '')
    .replace(BLOCKQUOTES, '')
    .replace(LIST_MARKERS, '')
    .replace(EMPHASIS, '$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Plain-text preview, cut on a word boundary and ellipsised. */
export function buildExcerpt(markdown: string, maxLength = 280): string {
  const text = markdownToPlainText(markdown);
  if (text.length <= maxLength) return text;

  const clipped = text.slice(0, maxLength - 1);
  const lastSpace = clipped.lastIndexOf(' ');
  const base = lastSpace > maxLength * 0.6 ? clipped.slice(0, lastSpace) : clipped;
  return `${base.replace(/[\s,.;:!?-]+$/, '')}…`;
}

/** Minutes to read, counting fenced code blocks at a slower rate. */
export function estimateReadingMinutes(markdown: string): number {
  const codeBlocks = markdown.match(FENCED_CODE) ?? [];
  const codeLines = codeBlocks.reduce((total, block) => total + block.split('\n').length, 0);
  const words = markdownToPlainText(markdown).split(/\s+/).filter(Boolean).length;

  const minutes = words / WORDS_PER_MINUTE + codeLines / CODE_LINES_PER_MINUTE;
  return Math.max(1, Math.round(minutes));
}
