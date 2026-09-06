import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils/cn';

/**
 * Sanitisation policy.
 *
 * Post bodies are user input rendered into other users' browsers, so the
 * pipeline is explicit: parse markdown, then strip everything not on this
 * allow-list, then highlight. Raw HTML is never enabled, and the allow-list
 * only widens by the `className` values highlight.js needs and the attributes
 * GitHub-flavoured markdown produces (task lists, table alignment).
 */
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ['className', /^language-./, 'hljs']],
    span: [...(defaultSchema.attributes?.span ?? []), ['className', /^hljs-./]],
    input: [...(defaultSchema.attributes?.input ?? []), 'checked', 'disabled', 'type'],
    th: [...(defaultSchema.attributes?.th ?? []), 'align'],
    td: [...(defaultSchema.attributes?.td ?? []), 'align'],
    a: [...(defaultSchema.attributes?.a ?? []), 'target', 'rel'],
  },
};

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('prose-devlink prose max-w-none dark:prose-invert', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        // Order matters: sanitise the tree *before* the highlighter adds its
        // own spans, so nothing the highlighter emits can be smuggled through.
        rehypePlugins={[
          [rehypeSanitize, schema],
          [rehypeHighlight, { detect: true }],
        ]}
        components={{
          a: ({ href, children: content }) => {
            const isExternal = Boolean(href && /^https?:\/\//.test(href));
            return (
              <a
                href={href}
                {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}
              >
                {content}
              </a>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Comment bodies get a tighter rhythm than a full post. */
export function MarkdownCompact({ children }: { children: string }) {
  return (
    <Markdown className="prose-sm [&_h1]:text-base [&_h2]:text-base [&_h3]:text-sm [&_p]:my-2 [&_pre]:my-2.5 [&_ul]:my-2">
      {children}
    </Markdown>
  );
}
