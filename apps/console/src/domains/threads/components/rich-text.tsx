import { Fragment } from "react";

const INLINE_TOKEN_RE =
  /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<]+[^\s<.,;:!?)])/;

function renderInline(text: string) {
  return text.split(new RegExp(INLINE_TOKEN_RE.source, "g")).map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (
      part.startsWith("*") &&
      part.endsWith("*") &&
      !part.startsWith("**") &&
      part.length > 2
    ) {
      return (
        <em key={i} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded-[4px] border border-border/60 bg-muted/70 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const mdLink = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (mdLink) {
      return (
        <a
          key={i}
          href={mdLink[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--portal-accent-text)] underline decoration-current/40 underline-offset-4 transition-colors hover:decoration-current"
        >
          {mdLink[1]}
        </a>
      );
    }
    if (/^https?:\/\/[^\s<]+$/.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-[var(--portal-accent-text)] underline decoration-current/40 underline-offset-4 transition-colors hover:decoration-current"
        >
          {part}
        </a>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function renderTextBlock(block: string) {
  const lines = block.split("\n");
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];
  let quoteLines: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (!listItems.length) return;
    nodes.push(
      <ul
        key={`${keyPrefix}-ul`}
        className="my-2 list-disc space-y-1 pl-5 text-inherit"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  const flushQuote = (keyPrefix: string) => {
    if (!quoteLines.length) return;
    nodes.push(
      <blockquote
        key={`${keyPrefix}-bq`}
        className="my-2 border-l-2 border-border pl-3.5 text-muted-foreground"
      >
        {quoteLines.map((line, idx) => (
          <Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(line)}
          </Fragment>
        ))}
      </blockquote>,
    );
    quoteLines = [];
  };

  lines.forEach((line, idx) => {
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      flushQuote(`l${idx}`);
      listItems.push(bullet[1]);
      return;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushList(`l${idx}`);
      quoteLines.push(quote[1]);
      return;
    }

    flushList(`l${idx}`);
    flushQuote(`l${idx}`);
    nodes.push(
      <Fragment key={`l${idx}`}>
        {idx > 0 && nodes.length > 0 && "\n"}
        {renderInline(line)}
      </Fragment>,
    );
  });

  flushList("end");
  flushQuote("end");
  return nodes;
}

export function RichText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="whitespace-pre-wrap break-words text-inherit">
      {text.split(/(```[\s\S]*?```)/g).map((block, index) =>
        block.startsWith("```") ? (
          <pre
            key={index}
            className="my-3 overflow-x-auto rounded-[8px] border border-border bg-muted/50 p-3.5 font-mono text-[13px] leading-relaxed text-foreground"
          >
            <code>{block.slice(3, -3).replace(/^\w*\n/, "")}</code>
          </pre>
        ) : (
          <Fragment key={index}>{renderTextBlock(block)}</Fragment>
        ),
      )}
    </div>
  );
}
