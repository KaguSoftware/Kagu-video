"use client";
import type { PromptEntry } from "@studio/schema";
import { ArrowUp, History, Undo2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ago } from "@/lib/format";

type Props = {
  /** what a prompt applies to right now: "Whole script", "3 lines · L2.1–L2.3", "Scene S12" */
  scope: string;
  placeholder: string;
  /** a few ready prompts, shown while the box is empty */
  examples: string[];
  /** a prompt can't be sent (another job is running, the script is locked) */
  disabled?: boolean;
  disabledReason?: string;
  /** this box's own change is on its way */
  running?: string | null;
  onSend: (direction: string) => Promise<boolean>;
  /** earlier prompts of this box, oldest first */
  history: PromptEntry[];
  /** what an entry's result reads as ("6 lines changed") */
  describe: (e: PromptEntry) => string;
  /** the latest prompt can still be undone */
  onUndo?: () => void;
  /** controls that go with the scope (tones and locks for selected lines) */
  tools?: ReactNode;
  /** puts text in the box and focuses it (a comment's "rewrite" button); a new `key` each time */
  seed?: { text: string; key: number } | null;
  className?: string;
};

/**
 * The prompt box: tell Claude what to change, in your own words, at any time.
 * Enter sends, Shift+Enter is a new line, "/" anywhere on the page jumps here.
 * The last result and its undo sit under the field; earlier prompts fold away.
 */
export function PromptBox({ scope, placeholder, examples, disabled, disabledReason, running, onSend, history, describe, onUndo, tools, seed, className = "" }: Props) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const ids = { field: useId(), list: useId() };
  const last = history.at(-1);
  const earlier = history.slice(0, -1).reverse();

  useEffect(() => {
    if (!seed) return;
    setText(seed.text);
    ref.current?.focus();
  }, [seed]);

  // "/" focuses the box from anywhere that isn't a text field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || (t.tagName === "INPUT" && !["checkbox", "radio", "button", "range"].includes((t as HTMLInputElement).type)))) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function send() {
    const d = text.trim();
    if (!d || disabled || sending) return;
    setSending(true);
    const ok = await onSend(d);
    setSending(false);
    if (ok) setText("");
  }

  const blocked = disabled || sending || Boolean(running);

  return (
    <section aria-label="Ask Claude for a change" className={`rounded-xl bg-lifted shadow-[0_24px_60px_-30px_oklch(0_0_0/0.9)] ring-1 ring-inset ring-line-strong ${className}`}>
      {tools && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline px-4 py-2.5">{tools}</div>}

      {open && earlier.length > 0 && (
        <ol id={ids.list} aria-label="Earlier prompts" className="max-h-56 space-y-3 overflow-y-auto overscroll-contain border-b border-hairline px-4 py-3 text-sm">
          {earlier.map((e) => (
            <li key={e.n} className={e.undone ? "opacity-55" : ""}>
              <p className="text-text">{e.direction}</p>
              <p className="mt-0.5 text-muted">{e.note}</p>
              <p className="mono mt-0.5 text-[0.6875rem] text-faint">
                {describe(e)}
                {e.undone ? " · undone" : ""} · {ago(e.at)}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form
        className="px-4 pb-3 pt-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={ids.field} className="flex min-w-0 items-center gap-2">
            <span className="eyebrow shrink-0 text-faint">Ask Claude</span>
            <span className="chip min-w-0 truncate !text-text">{scope}</span>
          </label>
          {earlier.length > 0 && (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={ids.list} className="inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-xs text-muted hover:text-text">
              <History className="size-3.5" aria-hidden />
              {open ? "Hide earlier" : `Earlier · ${earlier.length}`}
            </button>
          )}
        </div>

        <div className="mt-2 flex items-end gap-3">
          <textarea
            ref={ref}
            id={ids.field}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              } else if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
            }}
            rows={1}
            placeholder={disabled && disabledReason ? disabledReason : placeholder}
            disabled={disabled}
            className="block max-h-40 min-h-10 w-full resize-none bg-transparent py-2 text-[0.9375rem] leading-relaxed text-text caret-text outline-none placeholder:text-faint [field-sizing:content] disabled:cursor-not-allowed"
          />
          <button type="submit" disabled={blocked || !text.trim()} aria-label="Send to Claude" className="mb-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-[background-color,transform,opacity] duration-200 ease-soft hover:-translate-y-px hover:bg-accent-hover disabled:translate-y-0 disabled:opacity-30">
            <ArrowUp className="size-4" strokeWidth={2.25} aria-hidden />
          </button>
        </div>

        {!text && !running && !disabled && (
          <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Examples">
            {examples.map((x) => (
              <button key={x} type="button" onClick={() => { setText(x); ref.current?.focus(); }} className="rounded-full px-2.5 py-0.5 text-xs text-muted ring-1 ring-inset ring-hairline transition-colors duration-150 hover:text-text hover:ring-line-strong">
                {x}
              </button>
            ))}
          </div>
        )}
      </form>

      {(running || last) && (
        <div role="status" aria-live="polite" className="border-t border-hairline px-4 py-2.5 text-sm">
          {running ? (
            <>
              <p className="text-text">
                <span className="text-muted">Claude is on it:</span> “{running}”
              </p>
              <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-hairline" aria-hidden>
                <div className="h-full w-2/5 rounded-full bg-text/60" style={{ animation: "sweep 1.8s var(--ease-out-quart) infinite" }} />
              </div>
            </>
          ) : last ? (
            <div className="flex items-start justify-between gap-4">
              <div className={`min-w-0 ${last.undone ? "opacity-55" : ""}`}>
                <p className="truncate text-muted" title={last.direction}>“{last.direction}”</p>
                <p className="mt-0.5 text-text">{last.note}</p>
                <p className="mono mt-0.5 text-[0.6875rem] text-faint">
                  {describe(last)}
                  {last.undone ? " · undone" : ""} · {ago(last.at)}
                </p>
              </div>
              {onUndo && !last.undone && (
                <button type="button" onClick={onUndo} disabled={disabled} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-text ring-1 ring-inset ring-line-strong hover:ring-muted disabled:opacity-40">
                  <Undo2 className="size-3.5" aria-hidden />
                  Undo
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
