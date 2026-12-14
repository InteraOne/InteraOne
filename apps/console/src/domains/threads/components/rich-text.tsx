import { Fragment } from "react";

export function RichText({ text }: { text: string }) {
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
          <Fragment key={index}>
            {block
              .split(
                /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g,
              )
              .map((part, i) => {
                if (part.startsWith("**") && part.endsWith("**"))
                  return (
                    <strong key={i} className="font-semibold text-foreground">
                      {part.slice(2, -2)}
                    </strong>
                  );
                if (part.startsWith("`") && part.endsWith("`"))
                  return (
                    <code
                      key={i}
                      className="rounded-[4px] border border-border/60 bg-muted/70 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
                    >
                      {part.slice(1, -1)}
                    </code>
                  );
                const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(
                  part,
                );
                return link ? (
                  <a
                    key={i}
                    href={link[2]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--portal-accent-text)] underline decoration-current/40 underline-offset-4 transition-colors hover:decoration-current"
                  >
                    {link[1]}
                  </a>
                ) : (
                  part
                );
              })}
          </Fragment>
        ),
      )}
    </div>
  );
}
