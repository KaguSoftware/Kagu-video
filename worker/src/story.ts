/**
 * The story steps (docs/PLAN.md section 3): brief → three master loop options
 * → (you pick) → loop map → narration. Each step's output is validated and
 * saved under projects/<id>/; steps.json remembers the input each finished
 * step ran on, so a rerun skips it unless its input changed or `force` is set.
 */
import { projectsDir, readJson, storyPaths, writeJson } from "@studio/project";
import {
  Brief,
  CommentsFile,
  countWords,
  defaultWpm,
  FORMAT_MINUTES,
  LECTURE_MIN_MINUTES,
  budgetOf,
  isBrand,
  LoopMapOutput,
  MasterOptionsOutput,
  NARRATIVES,
  isLecture,
  SHOWCASE_PROJECTS,
  SHOWCASE_SHOTS,
  NarrationFile,
  PickFile,
  StepsFile,
  type LoopMapOutput as LoopMap,
  type NarrativeId,
  type StepName,
} from "@studio/schema";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { checkAd, checkLoopMap } from "@studio/story";
import { callStep, type StepOutput } from "./call";
import { lectureText, lecturePaths, minutesForLecture, readLecture } from "./lecture";
import { typicalDurationMs } from "./usage";

export type Progress = (e: { step: StepName; phase: "start" | "attempt" | "done" | "skipped"; attempt?: number; estimateMs?: number }) => void;
export type RunOpts = { force?: boolean; signal?: AbortSignal; progress?: Progress };

export class StoryError extends Error {
  override name = "StoryError";
}

const now = () => new Date().toISOString();
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

// ---------------------------------------------------------------- reading

export function readBrief(id: string): Brief {
  const b = readJson(storyPaths(id).brief, Brief);
  if (!b) throw new StoryError(`there is no project "${id}" (no ${storyPaths(id).brief})`);
  return b;
}
export const readOptions = (id: string) => readJson(storyPaths(id).options, MasterOptionsOutput);
export const readPick = (id: string) => readJson(storyPaths(id).pick, PickFile);
export const readLoopMap = (id: string) => readJson(storyPaths(id).loopmap, LoopMapOutput);
export const readNarration = (id: string) => readJson(storyPaths(id).narration, NarrationFile);
export const readComments = (id: string) => readJson(storyPaths(id).comments, CommentsFile) ?? { version: 1 as const, comments: [] };
export const readSteps = (id: string) => readJson(storyPaths(id).steps, StepsFile) ?? { version: 1 as const, done: {} };

export function listProjects(): string[] {
  const dir = projectsDir();
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(storyPaths(d.name).brief))
    .map((d) => d.name)
    .sort();
}

/** Who Kagu is, for self-branding videos (the Kagu Software site: kagusoftware.com). The writer may say nothing about Kagu beyond this. */
export const KAGU_FACTS = {
  name: "Kagu Software",
  city: "Istanbul",
  line: "Software, done right.",
  does: "Websites, apps, platforms, hosting and AI. Built properly, and looked after.",
  address: "kagusoftware.com (say it as: kagu software dot com)",
} as const;

/** The real work a self-branding video may show: every project and every screen (packages/schema/src/showcase.ts). */
export function showcaseForClaude() {
  return {
    projects: SHOWCASE_PROJECTS,
    shots: Object.fromEntries(Object.entries(SHOWCASE_SHOTS).map(([id, s]) => [id, { project: s.project, kind: s.kind, description: s.description }])),
  };
}

/**
 * What Claude sees of the brief: no bookkeeping, plus the word budget. Self-branding briefs also carry who Kagu is and
 * the work it can show. Kagu Learn briefs carry the whole lecture text, the only source of facts, and the length the
 * material suggested at upload (a starting point the loop map may stretch; see planLength), so that later changes to
 * `minutes` don't change what the story steps were asked.
 */
export function briefForClaude(b: Brief) {
  const group = NARRATIVES[b.narrative].group;
  const lecture = isLecture(b.narrative) && b.lecture ? b.lecture : null;
  const minutes = lecture ? lecture.estimate : b.minutes;
  return {
    sentence: b.sentence, narrative: b.narrative, group, narrativeHint: NARRATIVES[b.narrative].hint, factual: b.factual, format: b.format, minutes, wpm: b.wpm, wordBudget: budgetOf({ minutes, wpm: b.wpm }), notes: b.notes,
    ...(b.origin === "mine" ? { ownScript: true } : {}),
    ...(group === "brand" ? { kagu: KAGU_FACTS, showcase: showcaseForClaude() } : {}),
    ...(lecture ? { lecture: { file: lecture.file, words: lecture.words, sections: lecture.sections, lengthFollowsMaterial: true, text: readLecture(b.id) ?? "" } } : {}),
  };
}

// ---------------------------------------------------------------- steps with skip-if-done

async function once<S extends StepName>(
  id: string,
  step: S,
  input: unknown,
  output: string,
  save: (out: StepOutput<S>) => void,
  o: RunOpts & { tools?: string[]; check?: (out: StepOutput<S>) => string[]; softCheck?: (out: StepOutput<S>) => string[] },
): Promise<"ran" | "skipped"> {
  const inputHash = hash({ step, input });
  const steps = readSteps(id);
  if (!o.force && steps.done[step]?.inputHash === inputHash && existsSync(output)) {
    o.progress?.({ step, phase: "skipped" });
    return "skipped";
  }
  o.progress?.({ step, phase: "start", estimateMs: typicalDurationMs(step) });
  const out = await callStep({ project: id, step, input, tools: o.tools, check: o.check, softCheck: o.softCheck, signal: o.signal, onAttempt: (attempt) => o.progress?.({ step, phase: "attempt", attempt }) });
  save(out);
  const fresh = readSteps(id);
  fresh.done[step] = { inputHash, finishedAt: now() };
  writeJson(storyPaths(id).steps, fresh);
  o.progress?.({ step, phase: "done" });
  return "ran";
}

// ---------------------------------------------------------------- 1. brief

/** `script`: Majed's own script. The project then skips the options and the writing: Claude only lays it out (src/prompt.ts). */
export type NewBrief = { sentence?: string; narrative: NarrativeId; format: "youtube" | "reel"; minutes?: number; wpm?: number; factual?: boolean; notes?: string; id?: string; script?: string; lecture?: Brief["lecture"] };

/** An own script's length at the speaking rate, to the nearest five seconds. Refused when it doesn't fit the format. */
export function minutesOf(script: string, format: "youtube" | "reel", wpm: number): number {
  const words = countWords(script);
  const minutes = Math.max(5, Math.round(((words / wpm) * 60) / 5) * 5) / 60;
  const { min, max } = FORMAT_MINUTES[format];
  const label = (m: number) => (m < 1 ? `${Math.round(m * 60)} s` : `${Math.round(m * 10) / 10} min`);
  if (minutes < min || minutes > max) throw new StoryError(`your script is ${words} words, about ${label(minutes)} at ${wpm} words a minute; a ${format === "reel" ? "Reel" : "YouTube video"} runs ${label(min)} to ${label(max)}`);
  return Math.round(minutes * 1000) / 1000;
}

/** The project's one-line premise when none is given for an own script: its first sentence. */
function firstSentence(script: string): string {
  const flat = script.replace(/^[ \t]*(narrator|kagu|client)[ \t]*:/gim, "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  const m = /^.{8,}?[.!?](?=\s|$)/.exec(flat);
  const s = (m?.[0] ?? flat).slice(0, 200).trim();
  return s.length >= 8 ? s : flat.slice(0, 200);
}

function slug(sentence: string): string {
  const words = sentence.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w && !["a", "an", "the", "of", "and", "to", "in", "on", "who", "that", "his", "her"].includes(w));
  return words.slice(0, 4).join("-").slice(0, 40) || "story";
}

export function createProject(input: NewBrief): Brief {
  const script = input.script?.trim();
  const wpm = input.wpm ?? defaultWpm(input.narrative);
  const sentence = input.sentence?.trim() || (script ? firstSentence(script) : "");
  const minutes = script ? minutesOf(script, input.format, wpm) : input.minutes;
  if (minutes === undefined) throw new StoryError("say how long the video is");
  let id = input.id ?? slug(sentence);
  if (!input.id) for (let n = 2; existsSync(storyPaths(id).dir); n++) id = `${slug(sentence)}-${n}`;
  else if (existsSync(storyPaths(id).brief)) throw new StoryError(`project "${id}" already exists`);
  const r = Brief.safeParse({
    version: 1,
    id,
    sentence,
    narrative: input.narrative,
    factual: input.factual ?? NARRATIVES[input.narrative]?.factual ?? false,
    format: input.format,
    minutes,
    wpm,
    notes: input.notes ?? "",
    origin: script ? "mine" : "claude",
    lecture: input.lecture ?? null,
    createdAt: now(),
  });
  if (!r.success) throw new StoryError(`the brief is not valid:\n  - ${r.error.issues.map((i) => `${i.path.join(".") || "brief"}: ${i.message}`).join("\n  - ")}`);
  writeJson(storyPaths(id).brief, r.data);
  if (script) {
    mkdirSync(dirname(storyPaths(id).source), { recursive: true });
    writeFileSync(storyPaths(id).source, `${script}\n`);
  }
  return r.data;
}

/** The lecture's title for a premise: its first line of real words. */
function lectureTitle(text: string, file: string): string {
  const line = text.split("\n").map((l) => l.trim()).find((l) => !/^\[(page|slide|section) \d+\]$/.test(l) && countWords(l) >= 2);
  const s = (line ?? "").slice(0, 200);
  return s.length >= 8 ? `Explain the lecture "${s}"` : `Explain the lecture in ${file}`;
}

/**
 * Kagu Learn: a project from a lecture file. The file is read first (a file that can't be read makes no project), its
 * length sets the starting length, then the file and its text are saved under story/.
 */
export async function createLectureProject(input: Omit<NewBrief, "script" | "lecture" | "format">, file: { name: string; bytes: Uint8Array }): Promise<Brief> {
  if (!isLecture(input.narrative)) throw new StoryError(`"${input.narrative}" is not a Kagu Learn topic; a lecture file goes with a Kagu Learn video`);
  const wpm = input.wpm ?? defaultWpm(input.narrative);
  const lecture = await lectureText(file.name, file.bytes);
  const estimate = minutesForLecture(lecture.words, wpm);
  const brief = createProject({
    ...input,
    format: "youtube",
    wpm,
    sentence: input.sentence?.trim() || lectureTitle(lecture.text, file.name),
    // the length follows the material unless Majed asked for more
    minutes: Math.max(estimate, input.minutes ?? 0),
    factual: true,
    lecture: { file: file.name, words: lecture.words, sections: lecture.sections, estimate: Math.max(estimate, input.minutes ?? 0) },
  });
  const p = lecturePaths(brief.id);
  mkdirSync(p.dir, { recursive: true });
  writeFileSync(p.original(file.name.slice(file.name.lastIndexOf(".")).toLowerCase()), file.bytes);
  writeFileSync(p.text, lecture.text);
  return brief;
}

/**
 * Kagu Learn: the video runs as long as the material needs. The loop map's budgets are kept as Claude planned them
 * (it may go past the upload estimate to cover every idea), and the brief's length is set to their sum.
 */
export function planLength(id: string, map: LoopMap): LoopMap {
  const brief = readBrief(id);
  if (!isLecture(brief.narrative)) return fitBudgets(map, budgetOf(brief));
  const minutes = syncLectureLength(id, map);
  return fitBudgets(map, budgetOf({ minutes, wpm: brief.wpm }));
}

/** Kagu Learn: sets the brief's length to the loop map's words (a script prompt or an undo can change it). Returns the minutes. */
export function syncLectureLength(id: string, map: LoopMap): number {
  const brief = readBrief(id);
  if (!isLecture(brief.narrative)) return brief.minutes;
  const total = map.loops.reduce((s, l) => s + l.wordBudget, 0);
  const minutes = Math.max(LECTURE_MIN_MINUTES, Math.round((total / brief.wpm) * 1000) / 1000);
  if (minutes !== brief.minutes) writeJson(storyPaths(id).brief, Brief.parse({ ...brief, minutes }));
  return minutes;
}

// ---------------------------------------------------------------- 2a. master loop options

export async function generateOptions(id: string, o: RunOpts = {}) {
  const brief = readBrief(id);
  const p = storyPaths(id);
  await once(id, "options", { brief: briefForClaude(brief) }, p.options, (out) => writeJson(p.options, out), o);
  return readOptions(id)!;
}

// ---------------------------------------------------------------- pick

export function pickOption(id: string, choice: string, o: { force?: boolean } = {}): PickFile {
  const options = readOptions(id);
  if (!options) throw new StoryError(`project "${id}" has no options yet; run \`pnpm story new\` (or generate options) first`);
  const key = /^[1-3]$/.test(choice) ? "ABC"[Number(choice) - 1] : choice.toUpperCase();
  const option = options.options.find((x) => x.id === key);
  if (!option) throw new StoryError(`there is no option "${choice}"; pick A, B or C (or 1–3)`);
  const prev = readPick(id);
  const narration = readNarration(id);
  if (prev && prev.optionId !== option.id && narration && !o.force) {
    throw new StoryError(`option ${prev.optionId} is already written up as a narration; picking ${option.id} would replace it. Pass --force to do that.`);
  }
  if (narration?.lockedAt) throw new StoryError(`the script is locked; unlock it before changing the story`);
  const pick: PickFile = { version: 1, optionId: option.id, option, pickedAt: prev?.optionId === option.id ? prev.pickedAt : now() };
  writeJson(storyPaths(id).pick, pick);
  return pick;
}

// ---------------------------------------------------------------- 2b. loop map

/** Scales loop budgets so they add up to the brief's budget exactly (Claude is close, code is exact). */
export function fitBudgets(map: LoopMap, total: number): LoopMap {
  const sum = map.loops.reduce((s, l) => s + l.wordBudget, 0);
  if (sum === total) return map;
  const scaled = map.loops.map((l) => Math.max(10, Math.round((l.wordBudget * total) / sum)));
  const drift = total - scaled.reduce((s, n) => s + n, 0);
  scaled[scaled.length - 1] = Math.max(10, scaled[scaled.length - 1]! + drift);
  return { ...map, loops: map.loops.map((l, i) => ({ ...l, wordBudget: scaled[i]! })) };
}

export async function generateLoopMap(id: string, o: RunOpts = {}) {
  const brief = readBrief(id);
  const pick = readPick(id);
  if (!pick) throw new StoryError(`pick a master loop option first: \`pnpm story pick ${id} <A|B|C>\``);
  const p = storyPaths(id);
  await once(id, "loopmap", { brief: briefForClaude(brief), option: pick.option }, p.loopmap, (out) => writeJson(p.loopmap, planLength(id, out)), {
    ...o,
    // the loop checker's map rules (plants, the ending's plants) are cheap to fix here, before any narration is written
    // (an ad has no plants to pay off: docs/ADS.md)
    check: (out) => (isBrand(brief.narrative) ? [] : checkLoopMap(out).filter((f) => f.level === "error").map((f) => f.message)),
  });
  return readLoopMap(id)!;
}

// ---------------------------------------------------------------- 2c. narration

export async function generateNarration(id: string, o: RunOpts = {}) {
  const brief = readBrief(id);
  const pick = readPick(id);
  const loopmap = readLoopMap(id);
  if (!pick || !loopmap) throw new StoryError(`the loop map is missing; run \`pnpm story pick ${id} <option>\` first`);
  const p = storyPaths(id);
  const existing = readNarration(id);
  const input = { brief: briefForClaude(brief), option: pick.option, loopmap };
  const steps = readSteps(id);
  const changed = steps.done.narration?.inputHash !== hash({ step: "narration", input });
  if (existing && (changed || o.force)) {
    if (existing.lockedAt) throw new StoryError(`the script is locked; unlock it before writing a new narration`);
    const edited = existing.updatedAt !== steps.done.narration?.finishedAt;
    if (edited && !o.force) throw new StoryError(`the narration has been edited since it was written; writing a new one would lose those edits. Pass --force to do that.`);
  }
  await once(
    id,
    "narration",
    input,
    p.narration,
    (out) => {
      const at = now();
      writeJson(p.narration, NarrationFile.parse({ version: 1, loops: out.loops, lockedAt: null, updatedAt: at }));
      // A new narration makes old review comments meaningless.
      const comments = readComments(id);
      if (comments.comments.some((c) => c.status === "open")) {
        writeJson(p.comments, { ...comments, comments: comments.comments.map((c) => (c.status === "open" ? { ...c, status: "superseded" as const, decidedAt: at } : c)) });
      }
    },
    { ...o, ...(isBrand(brief.narrative) ? { softCheck: (out: StepOutput<"narration">) => checkAd(out.loops.flatMap((l) => l.lines)) } : {}) },
  );
  // The narration's updatedAt is the moment it was written, so "edited since" can be told apart.
  const n = readNarration(id)!;
  const fresh = readSteps(id);
  if (fresh.done.narration && fresh.done.narration.finishedAt !== n.updatedAt) {
    fresh.done.narration.finishedAt = n.updatedAt;
    writeJson(p.steps, fresh);
  }
  return n;
}

/** Loop map and narration, after a pick: what `pnpm story pick` runs. */
export async function writeStory(id: string, o: RunOpts = {}) {
  await generateLoopMap(id, o);
  return generateNarration(id, o);
}
