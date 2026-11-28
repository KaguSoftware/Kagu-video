/**
 * Shared control vocabulary, after the Kagu Software site's buttons
 * (site.css .site-btn): a white pill for the one thing to do next, a
 * hairline pill for an alternative, plain text for the rest. One shape per
 * role, used on every screen.
 */

const base =
  "inline-flex items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap select-none " +
  "transition-[background-color,color,box-shadow,transform,border-color] duration-200 ease-soft " +
  "disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:shadow-none";

export const button = {
  /** The one thing to do next: white pill, black label, lifts a pixel. */
  primary: `${base} h-10 px-5 bg-accent text-accent-ink hover:-translate-y-px hover:bg-accent-hover hover:shadow-[0_0_0_4px_oklch(1_0_0/0.08)] active:translate-y-0`,
  /** A real alternative: a hairline pill. */
  secondary: `${base} h-10 px-[1.125rem] text-text ring-1 ring-inset ring-line-strong hover:ring-muted`,
  /** Everything else. */
  quiet: `${base} h-9 px-3.5 text-muted hover:text-text hover:bg-white/[0.06]`,
};

/** The same roles, set on the script sheet. */
export const paperButton = {
  primary: `${base} h-8 px-4 bg-ink text-room hover:bg-accent-hover hover:shadow-[0_0_0_4px_oklch(1_0_0/0.08)]`,
  secondary: `${base} h-8 px-3.5 text-ink ring-1 ring-inset ring-line-strong hover:ring-muted`,
  quiet: `${base} h-8 px-3 text-ink-muted hover:text-ink hover:bg-white/[0.06]`,
};

export const field =
  "w-full rounded-md bg-raised text-text placeholder:text-faint ring-1 ring-inset ring-line-strong " +
  "px-3.5 py-2.5 transition-shadow duration-200 caret-text " +
  "hover:ring-edge focus:outline-none focus-visible:outline-none focus:ring-muted focus:shadow-[0_0_0_4px_oklch(1_0_0/0.06)] " +
  "aria-[invalid=true]:ring-danger";

/** Field labels and legends: the mono label. */
export const label = "eyebrow text-muted";
export const hint = "text-sm text-faint";
