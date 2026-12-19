"use client";
import { countWords, defaultWpm, FORMAT_MINUTES, NARRATIVE_GROUPS, NARRATIVES, wordBudget, type NarrativeGroup, type NarrativeId } from "@studio/schema";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { z } from "zod";
import { button, field, hint, label } from "@/components/ui";
import { call, Job } from "@/lib/api";
import { minutesLabel } from "@/lib/format";

const LENGTHS = { youtube: [5, 8, 10, 12], reel: [0.5, 1, 1.25, 1.5] } as const;

/** Each group opens on its usual topic, format and length: a story is an 8-minute YouTube video, self-branding a Reel. */
const GROUP_DEFAULTS: Record<NarrativeGroup, { narrative: NarrativeId; format: "youtube" | "reel"; minutes: number; placeholder: string; hint: string }> = {
  story: {
    narrative: "mystery",
    format: "youtube",
    minutes: 8,
    placeholder: "A night-shift elevator repairman keeps getting calls from the thirteenth floor of a building that doesn't have one.",
    hint: 'One sentence. A premise, a true event or a "what if". Claude turns it into three different stories.',
  },
  brand: {
    narrative: "showcase",
    format: "reel",
    minutes: 0.5,
    placeholder: "A padel club owner wants people to book courts on their phone. Kagu shows them the Touch Padel app.",
    hint: "One sentence: who the client is and what they want. Kagu answers with the real work it built, in fast cuts.",
  },
};
const topics = (g: NarrativeGroup) => (Object.entries(NARRATIVES) as [NarrativeId, (typeof NARRATIVES)[NarrativeId]][]).filter(([, n]) => n.group === g);
/** An own script's length as the worker works it out (worker/src/story.ts minutesOf): words at the speaking rate, to five seconds. */
function scriptLength(script: string, format: "youtube" | "reel", wpm: number) {
  const words = countWords(script);
  const seconds = Math.max(5, Math.round((words / wpm) * 60 / 5) * 5);
  const { min, max } = FORMAT_MINUTES[format];
  return { words, seconds, fits: seconds >= min * 60 && seconds <= max * 60 };
}
const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const Created = z.object({ brief: z.object({ id: z.string() }).loose(), job: Job });

export function BriefForm() {
  const router = useRouter();
  const ids = { sentence: useId(), script: useId(), notes: useId(), err: useId() };
  const [writer, setWriter] = useState<"claude" | "me">("claude");
  const [script, setScript] = useState("");
  const [sentence, setSentence] = useState("");
  const [group, setGroup] = useState<NarrativeGroup>("story");
  const [narrative, setNarrative] = useState<NarrativeId>("mystery");
  const [format, setFormat] = useState<"youtube" | "reel">("youtube");
  const [minutes, setMinutes] = useState(8);
  const [factual, setFactual] = useState<boolean>(NARRATIVES.mystery.factual);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = writer === "me";
  const wpm = defaultWpm(narrative);
  const own = scriptLength(script, format, wpm);
  const tooShort = mine ? script.trim().length < 40 : sentence.trim().length < 8;
  const preset = GROUP_DEFAULTS[group];

  function pickGroup(g: NarrativeGroup) {
    if (g === group) return;
    const d = GROUP_DEFAULTS[g];
    setGroup(g);
    setNarrative(d.narrative);
    setFactual(NARRATIVES[d.narrative].factual);
    setFormat(d.format);
    setMinutes(d.minutes);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (tooShort) return setError(mine ? "Paste the whole script: at least a few lines." : "Write at least a few words: who, and what happens.");
    if (mine && !own.fits) return setError(`Your script runs about ${clockOf(own.seconds)}; a ${format === "reel" ? "Reel" : "YouTube video"} runs ${clockOf(FORMAT_MINUTES[format].min * 60)} to ${clockOf(FORMAT_MINUTES[format].max * 60)}. Pick the other format, or trim it.`);
    setBusy(true);
    setError(null);
    try {
      const extra = notes.trim() ? { notes: notes.trim() } : {};
      const body = mine ? { script: script.trim(), narrative, format, factual, ...extra } : { sentence: sentence.trim(), narrative, format, minutes, factual, ...extra };
      const r = await call("/projects", Created, { body });
      router.push(`/p/${r.brief.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-12 max-w-4xl space-y-12 border-t border-line-strong pt-10" noValidate>
      <fieldset>
        <legend className={label}>What are you making?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2" role="radiogroup">
          {(Object.entries(NARRATIVE_GROUPS) as [NarrativeGroup, (typeof NARRATIVE_GROUPS)[NarrativeGroup]][]).map(([g, info], i) => (
            <label key={g} className={`group cursor-pointer rounded-xl px-5 py-5 ring-1 ring-inset transition-[background-color,box-shadow] duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text ${group === g ? "bg-lifted ring-text" : "ring-hairline hover:bg-raised hover:ring-line-strong"}`}>
              <input type="radio" name="group" value={g} checked={group === g} onChange={() => pickGroup(g)} className="sr-only" />
              <span className="eyebrow text-muted"><span className="text-text">{String(i + 1).padStart(2, "0")}</span> / {topics(g).length} topics</span>
              <span className="mt-2 block font-serif text-[1.75rem] leading-tight text-text">{info.label}</span>
              <span className="mt-1 block text-sm leading-snug text-muted">{info.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={label}>Who writes it?</legend>
        <div className="mt-3 inline-flex rounded-full bg-raised p-1 ring-1 ring-inset ring-hairline">
          {([["claude", "Claude writes it"], ["me", "I'll write it"]] as const).map(([w, t]) => (
            <label key={w} className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text ${writer === w ? "bg-text text-room" : "text-muted hover:text-text"}`}>
              <input type="radio" name="writer" value={w} checked={writer === w} onChange={() => { setWriter(w); setError(null); }} className="sr-only" />
              {t}
            </label>
          ))}
        </div>
      </fieldset>

      {mine ? (
      <div>
        <label htmlFor={ids.script} className="sr-only">
          Your script
        </label>
        <textarea
          id={ids.script}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={12}
          autoFocus
          spellCheck
          placeholder={group === "brand" ? "Client: We need people to book courts from their phone.\nKagu: Then let me show you Touch Padel.\n…" : "The keeper climbs the stairs at dusk, like every night for three years.\nHe counts the oil. Drop by drop.\n…"}
          aria-invalid={Boolean(error) && (tooShort || !own.fits)}
          aria-describedby={error ? ids.err : undefined}
          className={`${field} min-h-72 resize-y rounded-xl px-5 py-4 font-serif text-[1.1875rem] leading-relaxed placeholder:text-faint/70`}
        />
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className={hint}>
            Paste it as it should be read. {group === "brand" ? "Start lines with Kagu: or Client: to say who speaks. " : ""}[Square brackets] are stage directions. Claude only splits it into lines and loops: every word stays yours.
          </p>
          {own.words > 0 && (
            <p className={`mono shrink-0 text-[0.6875rem] ${own.fits ? "text-faint" : "text-danger"}`} aria-live="polite">
              {own.words.toLocaleString("en-GB")} words · about {clockOf(own.seconds)} at {wpm} wpm{own.fits ? "" : ` · too ${own.seconds < FORMAT_MINUTES[format].min * 60 ? "short" : "long"} for a ${format === "reel" ? "Reel" : "YouTube video"}`}
            </p>
          )}
        </div>
      </div>
      ) : (
      <div>
        <label htmlFor={ids.sentence} className="sr-only">
          The premise, in one sentence
        </label>
        <textarea
          id={ids.sentence}
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          rows={3}
          autoFocus
          placeholder={preset.placeholder}
          aria-invalid={Boolean(error) && tooShort}
          aria-describedby={error ? ids.err : undefined}
          className={`${field} resize-none rounded-xl px-5 py-4 font-serif text-[1.625rem] leading-snug tracking-[-0.01em] placeholder:text-faint/70`}
        />
        <p className={`${hint} mt-2`}>{preset.hint}</p>
      </div>
      )}

      <fieldset>
        <legend className={label}>{group === "brand" ? "Topic" : "How it's told"}</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup">
          {topics(group).map(([id, n]) => (
            <label key={id} className={`cursor-pointer rounded-lg px-4 py-3.5 ring-1 ring-inset transition-[background-color,box-shadow] duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-text ${narrative === id ? "bg-lifted ring-text" : "ring-hairline hover:bg-raised hover:ring-line-strong"}`}>
              <input type="radio" name="narrative" value={id} checked={narrative === id} onChange={() => { setNarrative(id); setFactual(n.factual); }} className="sr-only" />
              <span className="flex items-center justify-between gap-3 font-serif text-xl leading-tight text-text">
                {n.label}
                {n.factual && <span className="chip shrink-0 !px-2 !text-[0.625rem]">fact-checked</span>}
              </span>
              <span className="mt-1 block text-xs leading-snug text-muted">{n.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-8 sm:grid-cols-2">
        <fieldset>
          <legend className={label}>Format</legend>
          <div className="mt-3 inline-flex rounded-full bg-raised p-1 ring-1 ring-inset ring-hairline">
            {(["youtube", "reel"] as const).map((f) => (
              <label key={f} className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text ${format === f ? "bg-text text-room" : "text-muted hover:text-text"}`}>
                <input type="radio" name="format" value={f} checked={format === f} onChange={() => { setFormat(f); setMinutes(f === "reel" ? 1.25 : 8); }} className="sr-only" />
                {f === "youtube" ? "YouTube 16:9" : "Reel 9:16"}
              </label>
            ))}
          </div>
        </fieldset>
        {mine ? (
          <div>
            <p className={label}>Length</p>
            <p className="mt-3 text-sm text-muted">Set by your script{own.words ? `: about ${clockOf(own.seconds)}` : ""}.</p>
            <p className="mt-2 text-xs text-faint">{format === "reel" ? `Reels run ${FORMAT_MINUTES.reel.min * 60}–${FORMAT_MINUTES.reel.max * 60} s.` : `YouTube videos run ${FORMAT_MINUTES.youtube.min}–${FORMAT_MINUTES.youtube.max} min.`}</p>
          </div>
        ) : (
        <fieldset>
          <legend className={label}>Length</legend>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {LENGTHS[format].map((m) => (
              <label key={m} className={`cursor-pointer rounded-full px-3.5 py-1.5 font-mono text-xs ring-1 ring-inset transition-colors duration-200 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text ${minutes === m ? "bg-text text-room ring-text" : "text-muted ring-line-strong hover:text-text hover:ring-muted"}`}>
                <input type="radio" name="minutes" value={m} checked={minutes === m} onChange={() => setMinutes(m)} className="sr-only" />
                {minutesLabel(m)}
              </label>
            ))}
            <span className="ml-1 font-mono text-[0.6875rem] text-faint">≈ {wordBudget(minutes, wpm).toLocaleString("en-GB")} words at {wpm} wpm</span>
          </div>
          <p className="mt-2 text-xs text-faint">
            {format === "reel" ? `Reels run ${FORMAT_MINUTES.reel.min * 60}–${FORMAT_MINUTES.reel.max * 60} s: one master loop, two or three micro loops.` : "One chapter loop every 45–90 seconds."}
          </p>
        </fieldset>
        )}
      </div>

      {group === "brand" ? (
        <p className="flex items-start gap-3 rounded-lg border border-hairline px-4 py-3.5 text-sm text-muted">
          <span className="chip shrink-0">kagu + client</span>
          <span>A dialogue: the Kagu mark and the client, each with their own voice. Kagu only names features on real screens of the work, so nothing needs a fact-check.</span>
        </p>
      ) : (
      <fieldset>
        <legend className={label}>Is it true?</legend>
        <div className="mt-3 flex flex-wrap gap-6 text-sm">
          {[
            { v: true, t: "A true story", d: "Every claim is checked on the web, with sources." },
            { v: false, t: "Fiction", d: "Checked for consistency: names, timeline, world rules." },
          ].map((o) => (
            <label key={String(o.v)} className="flex max-w-xs cursor-pointer gap-3">
              <input type="radio" name="factual" checked={factual === o.v} onChange={() => setFactual(o.v)} className="mt-1.5 accent-[var(--color-text)]" />
              <span>
                <span className="font-serif text-xl leading-tight text-text">{o.t}</span>
                <span className="block text-muted">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      )}

      <div>
        <label htmlFor={ids.notes} className={label}>
          {mine ? "Notes for Claude" : "Direction for the writer"} <span className="font-normal text-faint">(optional)</span>
        </label>
        <textarea id={ids.notes} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={mine ? "How it should be performed, who it's for. Your words won't change." : "Tone, audience, a detail it must include."} className={`${field} mt-2 resize-y`} />
      </div>

      <div className="flex flex-wrap items-center gap-5 border-t border-hairline pt-8">
        <button type="submit" disabled={busy} className={button.primary}>
          {busy ? "Starting…" : mine ? "Lay out my script" : "Write three options"}
        </button>
        <span className="font-mono text-[0.6875rem] text-faint">{mine ? "A minute or two" : "Usually under a minute"}</span>
        {error && (
          <p id={ids.err} role="alert" className="w-full text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
