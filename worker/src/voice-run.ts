/**
 * Voices a project through the local audio service (audio/). The work behind
 * both `pnpm voice` (src/voice.ts) and the app's voice step (a queued job).
 *
 * One /line request per script line (a line whose text, energy, seed,
 * reference and model are unchanged comes back from the service's cache at
 * once), shared out across every copy of the audio service that answers
 * (scripts/helper.sh starts KAGU_VIDEO_VOICE_COPIES of them), then one
 * /master request that builds the narration track and
 * voice.json. A retake is remembered in projects/<id>/audio/overrides.json so
 * a later full run does not undo it. The voices are the project's picks
 * (audio/voice-choice.json): one for the narrator, and one per speaker of a
 * dialogue that has its own; when nothing is picked, the built-in voice, or
 * the ad voices and the ad read in a self-branding video (docs/ADS.md). No
 * effect is ever added on its own: only the ones in audio/fx.json.
 */
import { FxFile, LineId, ScriptFile, formatIssues, voiceFor, type FxPreset, type Speaker, type VoiceFile } from "@studio/schema";
import { projectPaths, readOf, readVoice, readVoiceChoiceFile, syncAudio } from "@studio/project";
import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export class VoiceError extends Error {
  override name = "VoiceError";
}

const Overrides = z.record(LineId, z.strictObject({ seed: z.int().optional(), energy: z.int().min(1).max(5).optional() }));
const Take = z.object({
  id: z.string(),
  key: z.string(),
  state: z.enum(["cached", "generated"]),
  seed: z.int(),
  seedUsed: z.int(),
  attempts: z.int(),
  duration: z.number(),
  computeSeconds: z.number().optional(),
  quality: z.object({ status: z.enum(["ok", "warn", "fail"]), wer: z.number(), issues: z.array(z.string()), heard: z.string() }),
});
type Take = z.infer<typeof Take>;

export type VoiceOptions = {
  /** retake this line (new random seed unless `seed` is given) */
  line?: string;
  seed?: number;
  energy?: number;
  /** with `line` and `energy`: keep the line's seed, so only the energy changes (a retake picks a new seed) */
  keepSeed?: boolean;
  /** with `line`: put this voice effect on the whole line ("none" takes it off) */
  fx?: FxPreset | "none";
  /** put this effect on every line one speaker says ("none" takes the whole-line effects off them) */
  speakerFx?: { speaker: Speaker; preset: FxPreset | "none" };
  /** one VoiceId or recording path for every line; default: the project's picks, per speaker */
  reference?: string;
  url?: string;
  signal?: AbortSignal;
  /** one call per line as it finishes, and one before the first (i = 0) */
  onLine?: (e: { i: number; total: number; line: string; take?: Take }) => void;
  log?: (message: string) => void;
};

export type VoiceSummary = {
  lines: number;
  generated: number;
  reused: number;
  retried: number;
  durationS: number;
  wpm: number;
  lufs: number;
  truePeakDbtp: number;
  seconds: number;
  engine: string;
  device: string;
  /** lines whose take is not ok, to retake by ear */
  flagged: { id: string; status: "warn" | "fail"; heard: string; issues: string[] }[];
  failed: number;
  voice: VoiceFile;
};

export const audioUrl = (o: { url?: string } = {}) => o.url ?? process.env.STUDIO_AUDIO_URL ?? "http://127.0.0.1:8767";

/**
 * Where extra copies of the audio service may listen: STUDIO_AUDIO_URLS (comma
 * separated), or else the ports scripts/helper.sh gives them (8770 and up).
 * Each copy holds its own models and voices one line at a time, so more copies
 * voice more lines at once.
 */
export function extraAudioUrls(): string[] {
  const list = process.env.STUDIO_AUDIO_URLS?.split(",").map((u) => u.trim().replace(/\/$/, "")).filter(Boolean);
  if (list?.length) return list;
  return Array.from({ length: 7 }, (_, i) => `http://127.0.0.1:${8770 + i}`);
}

/** Copies of the audio service that answer now, the main one first. */
async function liveAudioUrls(base: string, pinned: boolean): Promise<string[]> {
  if (pinned) return [base];
  const candidates = [...new Set([base, ...extraAudioUrls()])];
  const up = await Promise.all(
    candidates.map(async (u) => {
      try {
        const r = await fetch(u + "/health", { signal: AbortSignal.timeout(1500) });
        return r.ok ? u : undefined;
      } catch {
        return undefined;
      }
    }),
  );
  const live = up.filter((u): u is string => Boolean(u));
  return live.length ? live : [base];
}

/** Each copy voices one line at a time, across every voice job in this worker. */
const busyCopies = new Set<string>();
const copyWaiters: Array<() => void> = [];
async function takeCopy(urls: readonly string[], signal?: AbortSignal): Promise<string> {
  for (;;) {
    signal?.throwIfAborted();
    const free = urls.find((u) => !busyCopies.has(u));
    if (free) {
      busyCopies.add(free);
      return free;
    }
    await new Promise<void>((r) => copyWaiters.push(r));
  }
}
function giveCopy(url: string): void {
  busyCopies.delete(url);
  for (const wake of copyWaiters.splice(0)) wake();
}

/** Sets (or, with "none", removes) the whole-line voice effect of one line in audio/fx.json. Effects on single words stay. */
export function setLineFx(audioDir: string, line: string | readonly string[], preset: FxPreset | "none"): void {
  const fx = readFx(audioDir);
  for (const id of typeof line === "string" ? [line] : line) {
    const words = (fx.lines[id] ?? []).filter((e) => e.word !== undefined);
    const next = preset === "none" ? words : [{ preset }, ...words];
    if (next.length) fx.lines[id] = next;
    else delete fx.lines[id];
  }
  mkdirSync(audioDir, { recursive: true });
  writeFileSync(join(audioDir, "fx.json"), JSON.stringify(fx, null, 2) + "\n");
}

/** audio/fx.json: the voice effects picked on the Voice step and in the editor (none when missing). */
export function readFx(audioDir: string): FxFile {
  const file = join(audioDir, "fx.json");
  if (!existsSync(file)) return { version: 1, lines: {} };
  const r = FxFile.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!r.success) throw new VoiceError(`${file} is not valid: ${r.error.message}`);
  return r.data;
}

export async function voiceProject(id: string, o: VoiceOptions = {}): Promise<VoiceSummary> {
  const log = o.log ?? (() => {});
  const base = audioUrl(o);
  const paths = projectPaths(id);

  if (!existsSync(paths.scriptJson)) throw new VoiceError(`no script for "${id}": looked for ${paths.scriptJson}`);
  const rawScript: unknown = JSON.parse(readFileSync(paths.scriptJson, "utf8"));
  const parsedScript = ScriptFile.safeParse(rawScript);
  if (!parsedScript.success) throw new VoiceError(`script.json is not valid:\n  - ${formatIssues("script.json", rawScript, parsedScript.error.issues).join("\n  - ")}`);
  const lines = parsedScript.data.lines;

  let overrides: z.infer<typeof Overrides> = {};
  if (existsSync(paths.overrides)) {
    const r = Overrides.safeParse(JSON.parse(readFileSync(paths.overrides, "utf8")));
    if (!r.success) throw new VoiceError(`${paths.overrides} is not valid: ${r.error.message}`);
    overrides = r.data;
  }
  const read = readOf(id);
  const choice = readVoiceChoiceFile(id);
  const reference: string = o.reference ?? choice.voice;
  const voiceOf = (speaker: Speaker | undefined): string => o.reference ?? voiceFor(choice, speaker);
  // the speakers whose voice differs from the narrator's, recorded in voice.json
  const speakers = Object.fromEntries([...new Set(lines.map((l) => l.speaker).filter((s): s is Speaker => Boolean(s) && s !== "narrator"))].map((s) => [s, voiceOf(s)]).filter(([, v]) => v !== reference));
  if (o.fx && !o.line) throw new VoiceError("a voice effect needs a line");
  if (o.speakerFx) {
    const ids = lines.filter((l) => (l.speaker ?? "narrator") === o.speakerFx!.speaker).map((l) => l.id);
    if (!ids.length) throw new VoiceError(`no line in the script is spoken by ${o.speakerFx.speaker}`);
    setLineFx(paths.audioDir, ids, o.speakerFx.preset);
    log(`${o.speakerFx.speaker}'s ${ids.length} lines: ${o.speakerFx.preset === "none" ? "no voice effect" : `voice effect ${o.speakerFx.preset}`}`);
  } else if (o.line && o.fx) {
    if (!lines.some((l) => l.id === o.line)) throw new VoiceError(`script has no line "${o.line}"`);
    setLineFx(paths.audioDir, o.line, o.fx);
    log(`${o.line}: ${o.fx === "none" ? "no voice effect" : `voice effect ${o.fx}`}`);
  } else if (o.line) {
    if (!lines.some((l) => l.id === o.line)) throw new VoiceError(`script has no line "${o.line}" (lines: ${lines.map((l) => l.id).join(", ")})`);
    const seed = o.seed ?? (o.keepSeed ? overrides[o.line]?.seed : randomInt(1, 1_000_000));
    const energy = o.energy ?? overrides[o.line]?.energy;
    if (energy !== undefined && !(Number.isInteger(energy) && energy >= 1 && energy <= 5)) throw new VoiceError(`energy must be 1–5`);
    if (seed !== undefined && !Number.isInteger(seed)) throw new VoiceError(`seed must be a whole number`);
    overrides[o.line] = { ...(seed === undefined ? {} : { seed }), ...(energy === undefined ? {} : { energy }) };
    mkdirSync(paths.audioDir, { recursive: true });
    writeFileSync(paths.overrides, JSON.stringify(overrides, null, 2) + "\n");
    log(`${o.keepSeed ? "re-voicing" : "retaking"} ${o.line}: ${seed === undefined ? "default seed" : `seed ${seed}`}${energy === undefined ? "" : `, energy ${energy}`}`);
  } else if (o.seed !== undefined || o.energy !== undefined) {
    throw new VoiceError("seed and energy only apply together with a line");
  }

  async function call<T>(path: string, schema: z.ZodType<T>, body?: unknown, at: string = base): Promise<T> {
    const signals = [AbortSignal.timeout(15 * 60_000), ...(o.signal ? [o.signal] : [])];
    const res = await fetch(at + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.any(signals),
    });
    if (!res.ok) throw new VoiceError(`audio service ${path} answered ${res.status}: ${(await res.text()).slice(0, 600)}`);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new VoiceError(`audio service ${path} sent something unexpected: ${parsed.error.message}`);
    return parsed.data;
  }

  const health = await call("/health", z.object({ engine: z.string(), device: z.string(), busy: z.boolean() })).catch((e) => {
    if (o.signal?.aborted) throw e;
    throw new VoiceError(`the audio service is not running at ${base}. Start it in another terminal:\n    cd audio && uv run python -m studio_audio.server`);
  });
  log(`voicing ${id}: ${lines.length} lines · voice ${reference}${Object.entries(speakers).map(([s, v]) => ` · ${s} ${v}`).join("")} · ${health.engine} on ${health.device}`);

  const keys: { id: string; key: string }[] = [];
  const flagged: VoiceSummary["flagged"] = [];
  let generated = 0;
  let retried = 0;
  const started = Date.now();
  const copies = await liveAudioUrls(base, Boolean(o.url));
  if (copies.length > 1) log(`  ${copies.length} copies of the voice answer: lines are voiced ${copies.length} at a time`);
  o.onLine?.({ i: 0, total: lines.length, line: lines[0]!.id });
  const keyOf: (string | undefined)[] = new Array(lines.length);
  const flaggedAt = new Map<string, number>();
  let done = 0;
  let next = 0;
  const voiceOne = async (i: number) => {
    const line = lines[i]!;
    const ov = overrides[line.id];
    const at = await takeCopy(copies, o.signal);
    let take: Take;
    try {
      take = await call(
        "/line",
        Take,
        {
          outDir: paths.audioDir,
          id: line.id,
          text: line.text,
          energy: ov?.energy ?? line.energy,
          ...(ov?.seed === undefined ? {} : { seed: ov.seed }),
          reference: voiceOf(line.speaker),
          read,
        },
        at,
      );
    } finally {
      giveCopy(at);
    }
    keyOf[i] = take.key;
    if (take.state === "generated") generated++;
    if (take.attempts > 1) retried++;
    const note = take.state === "cached" ? "cached" : `${take.computeSeconds?.toFixed(1)}s compute, ${take.attempts} take${take.attempts > 1 ? "s" : ""}`;
    log(`  ${take.quality.status === "ok" ? "✓" : take.quality.status === "warn" ? "!" : "✗"} ${line.id.padEnd(5)} ${take.duration.toFixed(2)}s  ${note}${take.quality.issues.length ? `  · ${take.quality.issues[0]}` : ""}`);
    if (take.quality.status !== "ok") {
      flaggedAt.set(line.id, i);
      flagged.push({ id: line.id, status: take.quality.status, heard: take.quality.heard, issues: take.quality.issues });
    }
    o.onLine?.({ i: ++done, total: lines.length, line: line.id, take });
  };
  // as many lines in flight as there are copies; each copy still voices one line at a time
  await Promise.all(
    Array.from({ length: Math.min(copies.length, lines.length) }, async () => {
      for (let i = next++; i < lines.length; i = next++) await voiceOne(i);
    }),
  );
  lines.forEach((l, i) => keys.push({ id: l.id, key: keyOf[i]! }));
  flagged.sort((a, b) => flaggedAt.get(a.id)! - flaggedAt.get(b.id)!);

  // Voice effects: only the ones picked on the Voice step or in the editor (audio/fx.json).
  const fx = readFx(paths.audioDir);
  await call("/master", z.object({ version: z.literal(1) }).passthrough(), {
    outDir: paths.audioDir,
    lines: keys.map((k) => (fx.lines[k.id] ? { ...k, fx: fx.lines[k.id] } : k)),
    reference,
    read,
    ...(Object.keys(speakers).length ? { speakers } : {}),
  });

  // voice.json is written by Python; zod is the judge of whether it is right.
  const voice = readVoice(id);
  if (!voice || !voice.ok) throw new VoiceError(`voice.json written by the service is not valid:\n  - ${voice ? voice.errors.join("\n  - ") : "missing"}`);
  syncAudio(id);

  const t = voice.data.track;
  // the speaking rate the story engine budgets with (docs/PLAN.md section 3): words over the whole track, pauses included
  const spoken = lines.reduce((n, l) => n + l.text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);
  return {
    lines: lines.length,
    generated,
    reused: lines.length - generated,
    retried,
    durationS: t.duration,
    wpm: Math.round((spoken / t.duration) * 60),
    lufs: t.loudness.integratedLufs,
    truePeakDbtp: t.loudness.truePeakDbtp,
    seconds: (Date.now() - started) / 1000,
    engine: health.engine,
    device: health.device,
    flagged,
    failed: voice.data.lines.filter((l) => l.quality.status === "fail").length,
    voice: voice.data,
  };
}
