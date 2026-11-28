/**
 * Kagu brand pieces, after the Kagu Software site (Kagu-website
 * src/components/KaguMark.tsx, the hlabel / work-idx labels, the row arrow).
 * Server-safe: no hooks.
 */
import { Fragment, type CSSProperties, type ReactNode } from "react";

/* The kagu bird: geometry from the 2026 mark (normalised to a 1079-wide box). */
export const RIBBON = "M 1078 0 L 778 0 Q 741 0 719 19 L 459 262 L 340 146 L 104 146 L 218 256 L 345 368 L 564 369 L 663 463 L 911 486 L 733 317 Z";
export const FOLD = "M 104 146 L 0 256 L 218 256 Z";
export const WING = "M 1078 0 L 778 0 Q 741 0 719 19 L 345 368 L 677 368 Z";

/** The mark. "outline" is the header's 1.5px line drawing; "fill" the tonal one. */
export function KaguMark({ height = 16, variant = "outline", className, title }: { height?: number; variant?: "outline" | "fill"; className?: string; title?: string }) {
  const stroke = variant === "outline" ? ({ fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const) : null;
  return (
    <svg viewBox="0 0 1079 486" height={height} className={className} fill={stroke ? "none" : "currentColor"} style={stroke ? { overflow: "visible" } : undefined} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <path d={RIBBON} opacity={stroke ? 1 : 0.6} {...stroke} />
      <path d={FOLD} opacity={stroke ? 1 : 0.5} {...stroke} />
      <path d={WING} {...stroke} />
    </svg>
  );
}

/** "01 / Stories": the mono index label that opens every section. */
export function Label({ n, children, className = "" }: { n?: string | number; children: ReactNode; className?: string }) {
  return (
    <span className={`eyebrow inline-flex items-baseline gap-3.5 text-muted ${className}`}>
      {n !== undefined && <span className="text-text">{typeof n === "number" ? String(n).padStart(2, "0") : n}</span>}
      {n !== undefined && <span aria-hidden className="-mx-1.5 text-faint">/</span>}
      <span>{children}</span>
    </span>
  );
}

/** The round arrow that ends a row; fills white when its row is hovered (put `group` on the row). */
export function RowArrow({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full border border-line-strong text-text transition-[background-color,border-color,color] duration-200 group-hover:border-text group-hover:bg-text group-hover:text-room group-focus-visible:border-text group-focus-visible:bg-text group-focus-visible:text-room ${className}`}>
      &rarr;
    </span>
  );
}

/**
 * A serif display title whose words rise out of their own masks, once, when
 * it mounts. Plain text only; reduced motion renders it at once.
 */
export function RiseTitle({ text, as: Tag = "h1", className = "", from = 0 }: { text: string; as?: "h1" | "h2" | "p" | "span"; className?: string; from?: number }) {
  const words = text.split(" ");
  return (
    <Tag className={`title-card ${className}`} aria-label={text}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span aria-hidden className="rise">
            <span style={{ "--i": from + i } as CSSProperties}>{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}
