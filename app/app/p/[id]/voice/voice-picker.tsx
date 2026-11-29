"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Pause, Play } from "lucide-react";
import type { FxPreset } from "@studio/schema";
import { call, fileUrl, VoiceChoice, VoicePreview, VoicesList, type VoiceOption } from "@/lib/api";
import { FxChoice } from "../editor/line-panel";

const GROUPS: { kind: VoiceOption["kind"]; title: string }[] = [
  { kind: "builtin", title: "Chatterbox" },
  { kind: "stock", title: "Stock voices" },
];

const WHO: Record<string, string> = { narrator: "Narrator", kagu: "Kagu", client: "Client" };
export const who = (s: string) => WHO[s] ?? s;

/** A recording cloned from the terminal (pnpm voice --reference) is not on offer here, but can still be the pick or the track. */
const labelOf = (id: string | undefined, options: VoiceOption[] | null) => options?.find((o) => o.id === id) ?? (id?.startsWith("clip:") ? { label: "Cloned recording", detail: "from the terminal" } : undefined);

/**
 * The voices for this project: one per speaker in the script (the narrator of a story; Kagu and the
 * client of a self-branding dialogue), each the studio voice or a stock voice. Picking saves at once
 * and changes nothing else; the next voice run reads that speaker's lines with it. Each voice can be
 * heard first, reading one of that speaker's own lines. Once voiced, an effect can go on all of a
 * speaker's lines in one go (`fxOf`, `onSpeakerFx`).
 */
export function VoicePicker({
  projectId,
  trackKey,
  busy,
  fxOf,
  onChange,
  onSpeakerFx,
}: {
  projectId: string;
  /** changes when the track does, so the picker reloads what each speaker was read with */
  trackKey: string;
  busy: boolean;
  /** the whole-line effect all of a speaker's lines share (null: none, "mixed": not the same), or undefined before the voice exists */
  fxOf: ((speaker: string) => FxPreset | null | "mixed") | undefined;
  onChange: () => void;
  onSpeakerFx: (speaker: string, preset: FxPreset | "none") => void;
}) {
  const [options, setOptions] = useState<VoiceOption[] | null>(null);
  const [state, setState] = useState<VoiceChoice | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);

  const load = useCallback(async () => {
    try {
      const [list, c] = await Promise.all([call("/voices", VoicesList), call(`/projects/${projectId}/voice/choice`, VoiceChoice)]);
      setOptions(list.voices);
      setState(c);
      setTab((t) => (t && c.cast.includes(t) ? t : c.cast[0]!));
      setOpen((o) => o || !c.voiced); // a project not voiced yet opens on the choice
    } catch (e) {
      setError((e as Error).message);
    }
  }, [projectId]);
  useEffect(() => void load(), [load, trackKey]);

  const cast = state?.cast ?? [];
  const speaker = tab ?? cast[0] ?? "narrator";
  const choice = state?.picked[speaker];
  const dialogue = cast.length > 1;
  const pending = state?.voiced ? cast.filter((s) => state.picked[s] !== state.voiced![s]) : [];

  async function pick(id: string) {
    if (!state || id === choice) return;
    setError(null);
    const before = state;
    setState({ ...state, picked: { ...state.picked, [speaker]: id } });
    try {
      await call(`/projects/${projectId}/voice/choice`, VoiceChoice.pick({}).loose(), { body: { voice: id, speaker } });
      onChange();
    } catch (e) {
      setState(before);
      setError((e as Error).message);
    }
  }

  function play(key: string, file: string) {
    const el = audio.current;
    if (!el) return;
    el.src = fileUrl(projectId, file);
    void el.play();
    setPlaying(key);
  }

  async function preview(id: string) {
    const key = `${speaker}|${id}`;
    const el = audio.current;
    if (playing === key) {
      el?.pause();
      return setPlaying(null);
    }
    el?.pause();
    if (previews[key]) return play(key, previews[key]);
    setError(null);
    setReading(key);
    try {
      const p = await call(`/projects/${projectId}/voice/preview`, VoicePreview, { body: { voice: id, speaker } });
      setPreviews((m) => ({ ...m, [key]: p.file }));
      setPreviewText(p.text);
      play(key, p.file);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(null);
    }
  }

  const fx = fxOf?.(speaker);

  return (
    <section aria-labelledby="voices-h" className="mt-10 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="voices-h" className="eyebrow text-muted">{dialogue ? "Voices" : "Narrator"}</h2>
          <dl className={`mt-1.5 flex flex-wrap gap-x-10 gap-y-2 ${dialogue ? "" : "[&_dt]:sr-only"}`}>
            {(cast.length ? cast : ["narrator"]).map((s) => {
              const v = labelOf(state?.picked[s], options);
              return (
                <div key={s} className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{who(s)}</dt>
                  <dd className="font-serif text-[1.625rem] leading-tight text-text">
                    {v ? v.label : options ? "Studio voice" : "…"}
                    {v && <span className="ml-3 align-middle font-sans text-sm text-muted">{v.detail}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="voices-list" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-muted transition-colors duration-200 hover:bg-white/[0.06] hover:text-text">
          {open ? "Done" : dialogue ? "Change the voices" : "Change the voice"}
          <ChevronDown aria-hidden size={15} className={`transition-transform duration-200 ease-soft ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {pending.length > 0 && (
        <p className="mt-3 max-w-2xl text-sm text-caution">
          {pending.map((s) => `${dialogue ? `${who(s)}'s lines are` : "The track is"} still in ${labelOf(state!.voiced![s], options)?.label ?? "another voice"}`).join("; ")}. Takes are kept per voice, so switching back is instant.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <audio ref={audio} onEnded={() => setPlaying(null)} onPause={() => setPlaying(null)} className="hidden" />

      {open && options && state && (
        <div id="voices-list" className="mt-6">
          {dialogue && (
            <div role="tablist" aria-label="Whose voice" className="mb-6 inline-flex rounded-full p-1 ring-1 ring-inset ring-hairline">
              {cast.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={s === speaker}
                  aria-controls="voices-panel"
                  onClick={() => setTab(s)}
                  onKeyDown={(e) => {
                    const i = cast.indexOf(s);
                    if (e.key === "ArrowRight") (e.preventDefault(), setTab(cast[(i + 1) % cast.length]!));
                    if (e.key === "ArrowLeft") (e.preventDefault(), setTab(cast[(i - 1 + cast.length) % cast.length]!));
                  }}
                  tabIndex={s === speaker ? 0 : -1}
                  className={`h-8 rounded-full px-4 text-sm font-medium transition-colors duration-150 ${s === speaker ? "bg-text text-room" : "text-muted hover:text-text"}`}
                >
                  {who(s)}
                </button>
              ))}
            </div>
          )}
          <div id="voices-panel" role={dialogue ? "tabpanel" : undefined} aria-label={dialogue ? `${who(speaker)}'s voice` : undefined}>
            <fieldset disabled={busy} className="space-y-7 disabled:opacity-60">
              <legend className="sr-only">{dialogue ? `Pick ${who(speaker)}'s voice` : "Pick the narrator"}</legend>
              {GROUPS.map((g) => {
                const list = options.filter((o) => o.kind === g.kind);
                if (!list.length) return null;
                return (
                  <div key={g.kind}>
                    <h3 className="mb-2.5 flex items-baseline gap-3 text-xs font-medium text-muted">
                      {g.title}
                      {g.kind === "stock" && <span className="font-normal text-faint">Kokoro, best rated first. Energy reads them a little slower or faster.</span>}
                    </h3>
                    <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {list.map((o) => (
                        <VoiceRow key={o.id} o={o} name={`voice-${speaker}`} checked={o.id === choice} inTrack={o.id === state.voiced?.[speaker]} reading={reading === `${speaker}|${o.id}`} playing={playing === `${speaker}|${o.id}`} onPick={() => void pick(o.id)} onPreview={() => void preview(o.id)} />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </fieldset>
            <p className="mt-6 max-w-3xl text-xs text-faint">
              {previewText ? <>Previews read {dialogue ? `${who(speaker)}'s` : "your"} line: <span className="text-muted">“{previewText}”</span></> : `Press play on a voice to hear it read ${dialogue ? `one of ${who(speaker)}'s lines` : "your opening line"}. The first listen takes a few seconds.`}
            </p>
            {fx !== undefined && (
              <div className="mt-8 border-t border-hairline pt-5">
                <p className="mb-2 text-xs font-medium text-muted">
                  Effect on all of {dialogue ? `${who(speaker)}'s` : "the"} lines
                  {fx === "mixed" && <span className="ml-2 font-normal text-faint">their lines differ now; picking one sets them all</span>}
                </p>
                <FxChoice label={`Voice effect on all of ${who(speaker)}'s lines`} current={fx === "mixed" ? undefined : (fx ?? undefined)} busy={busy} onPick={(p) => onSpeakerFx(speaker, p)} />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function VoiceRow({ o, name, checked, inTrack, reading, playing, onPick, onPreview }: { o: VoiceOption; name: string; checked: boolean; inTrack: boolean; reading: boolean; playing: boolean; onPick: () => void; onPreview: () => void }) {
  return (
    <li className={`flex h-14 items-center gap-1 rounded-md pr-1.5 ring-1 ring-inset transition-colors duration-150 ${checked ? "bg-lifted ring-text" : "ring-hairline hover:bg-raised"}`}>
      <label className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 pl-3.5 has-[:focus-visible]:rounded-md has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        <input type="radio" name={name} value={o.id} checked={checked} onChange={onPick} className="sr-only" />
        <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full ring-1 ring-inset ${checked ? "ring-text" : "ring-edge"}`}>
          {checked && <span className="size-2 rounded-full bg-text" />}
        </span>
        <span className="min-w-0">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-medium text-text">{o.label}</span>
            {inTrack && <span className="eyebrow shrink-0 text-[0.625rem] text-faint">in the track</span>}
          </span>
          <span className="block truncate text-xs text-muted">{o.note ? `${o.detail}, ${o.note}` : o.detail}</span>
        </span>
      </label>
      <button
        type="button"
        onClick={onPreview}
        aria-label={`${playing ? "Stop" : "Hear"} ${o.label}`}
        className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-white/[0.08] hover:text-text"
      >
        {reading ? <Loader2 aria-hidden size={15} className="animate-spin motion-reduce:animate-none" /> : playing ? <Pause aria-hidden size={15} /> : <Play aria-hidden size={15} />}
      </button>
    </li>
  );
}
