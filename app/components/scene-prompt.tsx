"use client";
import type { PromptEntry } from "@studio/schema";
import { useState } from "react";
import type { Job } from "@/lib/api";
import { PromptBox } from "./prompt-box";

type Props = {
  id: string;
  /** scenes the prompt is aimed at (the editor's selection); [] = the whole video */
  focus: string[];
  prompts: PromptEntry[];
  active: Job[];
  /** POSTs to the worker and reports any refusal; true when the job was queued */
  send: (path: string, body: unknown, label: string) => Promise<boolean>;
  className?: string;
};

/**
 * The prompt box for scenes (storyboard and editor): Claude changes the shots
 * the prompt is about, as one version. Undo rolls that version back while it
 * is still the latest.
 */
export function ScenePrompt({ id, focus, prompts, active, send, className }: Props) {
  const [asked, setAsked] = useState<string | null>(null);
  const history = prompts.filter((e) => e.scope === "scenes");
  const last = history.at(-1);
  const job = active.find((j) => j.kind === "revisescenes");
  return (
    <PromptBox
      className={className}
      scope={focus.length ? `Scene ${focus.join(", ")}` : "Whole video"}
      placeholder={focus.length ? `What should ${focus.join(", ")} show? “closer on his face”, “make it the reveal”` : "What should change? “more close-ups in loop 2”, “make it feel like night”"}
      examples={focus.length ? ["Closer on the face", "More dramatic", "Somewhere else", "Calmer camera"] : ["More close-ups", "Make it feel like night", "More movement", "Fewer camera moves"]}
      disabled={active.length > 0 && !job}
      disabledReason="Waiting for the job that's running."
      running={job ? (asked ?? job.label) : null}
      onSend={async (direction) => {
        const ok = await send(`/projects/${id}/edits/prompt`, { direction, focus }, `“${direction}”`);
        if (ok) setAsked(direction);
        return ok;
      }}
      history={history}
      describe={(e) => `${e.changed.length} scene${e.changed.length === 1 ? "" : "s"} changed${e.version ? ` · version ${e.version}` : ""}`}
      onUndo={last && !last.undone && last.version ? () => void send(`/projects/${id}/edits/prompt/undo`, {}, `Undo “${last.direction}”`) : undefined}
    />
  );
}
