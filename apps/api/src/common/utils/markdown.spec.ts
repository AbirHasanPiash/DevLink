import { buildExcerpt, estimateReadingMinutes, markdownToPlainText } from './markdown';

describe('markdownToPlainText', () => {
  it('drops fenced code blocks entirely', () => {
    const text = markdownToPlainText('Before\n\n```ts\nconst secret = 1;\n```\n\nAfter');
    expect(text).toBe('Before After');
  });

  it('keeps link text but not the URL', () => {
    expect(markdownToPlainText('See [the docs](https://example.com/a/b) now')).toBe(
      'See the docs now',
    );
  });

  it('keeps image alt text', () => {
    expect(markdownToPlainText('![a diagram](/x.png)')).toBe('a diagram');
  });

  it('unwraps emphasis, headings, quotes and list markers', () => {
    const source = ['# Title', '', '> quoted', '', '- **bold** item', '- _italic_ item'].join('\n');
    expect(markdownToPlainText(source)).toBe('Title quoted bold item italic item');
  });

  it('strips inline code fences but keeps the code text', () => {
    expect(markdownToPlainText('Run `pnpm dev` first')).toBe('Run pnpm dev first');
  });

  it('removes raw HTML tags', () => {
    expect(markdownToPlainText('<div class="x">hello</div>')).toBe('hello');
  });

  it('collapses all whitespace runs into single spaces', () => {
    expect(markdownToPlainText('a\n\n\n   b\t\tc')).toBe('a b c');
  });
});

describe('buildExcerpt', () => {
  it('returns short text unchanged and unellipsised', () => {
    expect(buildExcerpt('A short post body.')).toBe('A short post body.');
  });

  it('truncates on a word boundary and appends an ellipsis', () => {
    const excerpt = buildExcerpt('alpha bravo charlie delta echo foxtrot', 20);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(20);
    // Never cuts a word in half.
    expect(excerpt.slice(0, -1).trim().split(' ').at(-1)).toBe('charlie');
  });

  it('never exceeds the requested length', () => {
    const body = 'x'.repeat(1000);
    expect(buildExcerpt(body, 50).length).toBeLessThanOrEqual(50);
  });

  it('does not leave dangling punctuation before the ellipsis', () => {
    expect(buildExcerpt('one, two, three, four, five', 12)).not.toMatch(/[,\s-]…$/);
  });

  it('summarises prose rather than markup', () => {
    const excerpt = buildExcerpt('# Heading\n\n```js\nnoise()\n```\n\nThe actual sentence.');
    expect(excerpt).toBe('Heading The actual sentence.');
  });
});

describe('estimateReadingMinutes', () => {
  it('is at least one minute for anything', () => {
    expect(estimateReadingMinutes('hi')).toBe(1);
  });

  it('scales with word count at roughly 220 wpm', () => {
    expect(estimateReadingMinutes(Array.from({ length: 1100 }, () => 'word').join(' '))).toBe(5);
  });

  it('counts code more slowly than prose', () => {
    const codeLines = Array.from({ length: 120 }, (_, i) => `const v${i} = ${i};`).join('\n');
    const withCode = estimateReadingMinutes(`Intro.\n\n\`\`\`ts\n${codeLines}\n\`\`\``);
    const asProse = estimateReadingMinutes(`Intro.\n\n${codeLines}`);
    expect(withCode).toBeGreaterThan(asProse);
  });
});
