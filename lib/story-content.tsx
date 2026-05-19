import * as React from "react";
import Markdown from "react-markdown";

export function normalizeAssetUrl(url: string) {
  return url.startsWith("//") ? `https:${url}` : url;
}

export function StoryContentPreview({ content }: { content: string }) {
  if (!content.trim()) {
    return <p className="text-xs italic text-muted-foreground">Preview will appear here.</p>;
  }
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      <Markdown
        components={{
          p: ({ children, node }) => {
            // Markdown wraps stand-alone images in a paragraph, but our custom
            // `img` renderer emits a <figure> (block-level). <figure> in <p> is
            // invalid HTML and triggers a hydration error, so unwrap when the
            // paragraph contains an image.
            const containsImage = node?.children?.some(
              (c) => c.type === "element" && c.tagName === "img"
            );
            if (containsImage) return <>{children}</>;
            return <p className="mb-3 last:mb-0">{children}</p>;
          },
          strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          h1: ({ children }) => (
            <h1 className="mt-4 font-display text-2xl tracking-tight">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 font-display text-xl tracking-tight">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 font-display text-lg tracking-tight">{children}</h3>
          ),
          h4: ({ children }) => <h4 className="mt-3 font-semibold">{children}</h4>,
          ul: ({ children }) => <ul className="ml-5 list-disc space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="ml-5 list-decimal space-y-1">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-muted-foreground/40 pl-3 italic text-muted-foreground">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-2 hover:no-underline"
            >
              {children}
            </a>
          ),
          code: ({ children }) => (
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>
          ),
          hr: () => <hr className="my-4 border-muted-foreground/20" />,
          img: ({ src, alt }) => {
            const raw = typeof src === "string" ? src : "";
            if (!raw) return null;
            return (
              <figure className="my-3 w-full" style={{ maxWidth: "413.78px" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={normalizeAssetUrl(raw)}
                  alt={alt ?? ""}
                  className="block h-auto w-full rounded-sm object-cover"
                />
              </figure>
            );
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
