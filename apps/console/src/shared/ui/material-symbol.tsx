import type { CSSProperties } from "react";

type MaterialSymbolProps = {
  name: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
};

export function MaterialSymbol({ name, className = "", style, title }: MaterialSymbolProps) {
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      style={style}
    >
      {name}
    </span>
  );
}
