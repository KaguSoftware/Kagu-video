/**
 * Your own script, and the prompt box.
 *
 *   importScript  "I'll write the script": Claude lays a pasted script out as
 *                 loops and lines (energy, delivery, beats, plants) and works
 *                 out the loop map from what is there. Code checks that every
 *                 word is still yours, in order; a mismatch goes back to
 *                 Claude with the spot that differs.
 *   reviseScript  a prompt on the whole script ("make it scarier", "change the
 *                 ending"). Applied at once, with the script from before kept
 *                 for undo (prompts/<n>.json). Locked lines come back word for
 *                 word, or the answer is refused.
 *   undoPrompt    puts the script back as it was before the last prompt, while
 *                 nothing has been edited since.
 *
 * Prompts on selected lines stay the "rewrite with direction" suggestions
 * (src/review.ts); prompts on scenes are edits (src/edit-claude.ts). All of
 * them are logged in prompts.json, so the box shows what was asked and Claude
 * sees the last few prompts (so "even more" means something).
 */
import { readJson, storyPaths, writeJson } from "@studio/project";
import {
  allLines,
  budgetOf,
  countWords,
  isLecture,
  LoopMapOutput,
  NarrationFile,
  PromptLog,
  type Comment,
  type ImportOutput,
  type LoopMapOutput as LoopMap,
  type NarrationOutput,
  type PromptEntry,
  type ScriptLine,
} from "@studio/schema";
import { checkStory } from "@studio/story";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { callStep } from "./call";
import { factsForRewrite, narrationForClaude } from "./review";
import { briefForClaude, fitBudgets, readBrief, readComments, readLoopMap, readNarration, StoryError, syncLectureLength, type RunOpts } from "./story";
import { typicalDurationMs } from "./usage";

const now = () => new Date().toISOString();

// ---------------------------------------------------------------- the prompt log

export const readPrompts = (id: string): PromptLog => readJson(storyPaths(id).prompts, PromptLog) ?? { version: 1, entries: [] };

export function logPrompt(id: string, e: Omit<PromptEntry, "n" | "at" | "undone" | "after" | "version" | "focus"> & Partial<Pick<PromptEntry, "after" | "version" | "focus">>): PromptEntry {
  const log = readPrompts(id);
  const entry: PromptEntry = { n: (log.entries.at(-1)?.n ?? 0) + 1, at: now(), undone: false, after: null, version: null, focus: [], ...e };
  writeJson(storyPaths(id).prompts, { ...log, entries: [...log.entries, entry] });
  return entry;
}

export function markUndone(id: string, n: number): void {
  const log = readPrompts(id);
  writeJson(storyPaths(id).prompts, { ...log, entries: log.entries.map((e) => (e.n === n ? { ...e, undone: true } : e)) });
}

/** The last few prompts of a scope, for Claude: what was asked and what it did. */
export function recentPrompts(id: string, scope: PromptEntry["scope"], n = 6) {
  return readPrompts(id)
    .entries.filter((e) => e.scope === scope && !e.undone)
    .slice(-n)
    .map((e) => ({ asked: e.direction, did: e.note }));
}

// ---------------------------------------------------------------- your words, checked

const SPEAKER_LABEL = /^[ \t]*(narrator|kagu|client)[ \t]*:/gim;

/** A script as a list of words, for comparing: speaker labels, [stage directions] and punctuation at word edges don't count, case doesn't either. */
export function wordsOf(text: string): string[] {
  return text
    .replace(SPEAKER_LABEL, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/(^|\s)&(?=\s|$)/g, "$1and")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}

/** A word the voice can't read as written ("1923", "50%", "$300"): the lines spell it out, in up to eight words. */
const spelled = (w: string) => /\p{N}/u.test(w);

/**
 * Where the lines part ways with the script, in words a retry can act on;
 * null when they say the same thing. A number in the script matches whatever
 * words the lines spell it out with, up to the next word that matches.
 */
export function wordDiff(want: string[], got: string[]): string | null {
  let i = 0;
  let j = 0;
  while (i < want.length && j < got.length) {
    if (want[i] === got[j]) {
      i++;
      j++;
      continue;
    }
    if (!spelled(want[i]!)) break;
    const next = want[i + 1];
    let k = j + 1;
    while (k <= Math.min(got.length, j + 8) && (next === undefined ? k < got.length : got[k] !== next)) k++;
    if (k > Math.min(got.length, j + 8) || (next === undefined && k !== got.length)) break;
    i++;
    j = k;
  }
  if (i === want.length && j === got.length) return null;
  const at = (ws: string[], n: number) => (n >= ws.length ? "(the end)" : `"${ws.slice(n, n + 8).join(" ")}"`);
  const before = want.slice(Math.max(0, i - 6), i).join(" ");
  return `the lines must say the script word for word, in order (numbers and symbols spelled out as spoken is the one change allowed). After "${before || "(the start)"}" the script says ${at(want, i)} but your lines say ${at(got, j)} (word ${i + 1} of ${want.length}). Put the text back exactly; change only how it is split into lines.`;
}

/** Each loop's budget is the words it actually has: an own script is as long as it is. */
function budgetsFromText(map: LoopMap, n: NarrationOutput | NarrationFile): LoopMap {
  const words = new Map(n.loops.map((l) => [l.id, l.lines.reduce((s, x) => s + countWords(x.text), 0)]));
  return { ...map, loops: map.loops.map((l) => ({ ...l, wordBudget: Math.max(1, words.get(l.id) ?? l.wordBudget) })) };
}

/** Loop map and narration must have the same loops, in the same order. */
function sameLoops(map: LoopMap, n: NarrationOutput): string[] {
  const a = map.loops.map((l) => l.id).join(",");
  const b = n.loops.map((l) => l.id).join(",");
  return a === b ? [] : [`narration.loops (${b}) must be the loop map's loops, in order (${a})`];
}

// ---------------------------------------------------------------- 1. import: your own script

export function readSource(id: string): string | undefined {
  const f = storyPaths(id).source;
  return existsSync(f) ? readFileSync(f, "utf8") : undefined;
}

export async function importScript(id: string, o: RunOpts = {}): Promise<NarrationFile> {
  const brief = readBrief(id);
  const source = readSource(id);
  if (brief.origin !== "mine" || !source) throw new StoryError(`project "${id}" has no script of yours to lay out`);
  const existing = readNarration(id);
  if (existing?.lockedAt) throw new StoryError("the script is locked; unlock it first");
  if (existing && !o.force) return existing;
  const want = wordsOf(source);
  const p = storyPaths(id);

  o.progress?.({ step: "import", phase: "start", estimateMs: typicalDurationMs("import") });
  const out: ImportOutput = await callStep({
    project: id,
    step: "import",
    input: { brief: briefForClaude(brief), script: source },
    signal: o.signal,
    onAttempt: (attempt) => o.progress?.({ step: "import", phase: "attempt", attempt }),
    check: (r) => {
      const diff = wordDiff(want, wordsOf(r.narration.loops.flatMap((l) => l.lines.map((x) => x.text)).join(" ")));
      return [...sameLoops(r.loopmap, r.narration), ...(diff ? [diff] : [])];
    },
  });
  o.progress?.({ step: "import", phase: "done" });

  const at = now();
  const first = out.narration.loops[0]!.lines[0]!.text;
  writeJson(p.pick, { version: 1, optionId: "A", option: { id: "A", ...out.story, hook: first }, pickedAt: at });
  writeJson(p.loopmap, LoopMapOutput.parse(budgetsFromText(out.loopmap, out.narration)));
  writeJson(p.narration, NarrationFile.parse({ version: 1, loops: out.narration.loops, lockedAt: null, updatedAt: at }));
  return readNarration(id)!;
}

// ---------------------------------------------------------------- 2. a prompt on the whole script

const keyOf = (f: { code: string; loopId?: string; lineIds: string[] }) => `${f.code}|${f.loopId ?? ""}|${f.lineIds.join(",")}`;

/** The narration file Claude's answer becomes: locks and sources carried over where a line is unchanged. */
function merge(prev: NarrationFile, next: NarrationOutput, at: string): NarrationFile {
  const old = new Map(allLines(prev).map((l) => [l.id, l]));
  return NarrationFile.parse({
    version: 1,
    lockedAt: null,
    updatedAt: at,
    loops: next.loops.map((loop) => ({
      id: loop.id,
      lines: loop.lines.map((l) => {
        const was = old.get(l.id);
        const same = was && was.text.trim() === l.text.trim();
        return { ...l, locked: Boolean(was?.locked && same), sources: same ? was!.sources : [] };
      }),
    })),
  });
}

/** Line ids whose words, energy, delivery or speaker differ, plus lines that are gone. */
export function changedLines(prev: NarrationFile, next: NarrationFile): string[] {
  const old = new Map(allLines(prev).map((l) => [l.id, l]));
  const now_ = new Map(allLines(next).map((l) => [l.id, l]));
  const differs = (a: ScriptLine, b: ScriptLine) => a.text !== b.text || a.energy !== b.energy || a.delivery !== b.delivery || a.speaker !== b.speaker;
  return [...allLines(next).filter((l) => !old.has(l.id) || differs(old.get(l.id)!, l)).map((l) => l.id), ...[...old.keys()].filter((k) => !now_.has(k))];
}

export async function reviseScript(id: string, direction: string, o: RunOpts = {}): Promise<{ entry: PromptEntry; warnings: string[] }> {
  if (!direction.trim()) throw new StoryError("say what to change");
  const brief = readBrief(id);
  const loopmap = readLoopMap(id);
  const narration = readNarration(id);
  if (!loopmap || !narration) throw new StoryError(`project "${id}" has no script yet`);
  if (narration.lockedAt) throw new StoryError("the script is locked; unlock it before changing it");
  const locked = allLines(narration).filter((l) => l.locked);
  const opts = { budget: budgetOf(brief), wpm: brief.wpm };
  const before = new Set(checkStory(loopmap, narration, opts).findings.filter((f) => f.level === "error").map(keyOf));
  // an own script keeps its words, and a lecture video runs as long as the material needs: budgets follow the text
  const followsText = brief.origin === "mine" || isLecture(brief.narrative);
  const fit = (map: LoopMap, n: NarrationOutput) => (followsText ? budgetsFromText(map, n) : fitBudgets(map, budgetOf(brief)));
  const added = (r: { loopmap: LoopMap; narration: NarrationOutput }) => {
    const map = fit(r.loopmap, r.narration);
    const budget = isLecture(brief.narrative) ? map.loops.reduce((s, l) => s + l.wordBudget, 0) : opts.budget;
    return checkStory(map, merge(narration, r.narration, now()), { ...opts, budget })
      .findings.filter((f) => f.level === "error" && !before.has(keyOf(f)))
      .map((f) => `loop checker: ${f.message}`);
  };

  o.progress?.({ step: "revise", phase: "start", estimateMs: typicalDurationMs("revise") });
  const out = await callStep({
    project: id,
    step: "revise",
    input: { brief: briefForClaude(brief), loopmap, narration: narrationForClaude(narration), factcheck: factsForRewrite(id), direction: direction.trim(), earlier: recentPrompts(id, "script") },
    signal: o.signal,
    onAttempt: (attempt) => o.progress?.({ step: "revise", phase: "attempt", attempt }),
    check: (r) => {
      const got = new Map(r.narration.loops.flatMap((l) => l.lines).map((l) => [l.id, l.text.trim()]));
      const errors = sameLoops(r.loopmap, r.narration);
      for (const l of locked) if (got.get(l.id) !== l.text.trim()) errors.push(`${l.id} is locked: it must come back with the same id and exactly the text "${l.text}"`);
      return errors;
    },
    softCheck: added,
  });
  o.progress?.({ step: "revise", phase: "done" });

  const p = storyPaths(id);
  const log = readPrompts(id);
  const n = (log.entries.at(-1)?.n ?? 0) + 1;
  mkdirSync(p.promptsDir, { recursive: true });
  writeJson(join(p.promptsDir, `${n}.json`), { loopmap, narration });

  const at = now();
  const next = merge(narration, out.narration, at);
  const changed = changedLines(narration, next);
  const fitted = LoopMapOutput.parse(fit(out.loopmap, out.narration));
  writeJson(p.loopmap, fitted);
  syncLectureLength(id, fitted);
  writeJson(p.narration, next);
  // review comments on lines that changed no longer fit them
  const gone = new Set(changed);
  const comments = readComments(id);
  if (comments.comments.some((c) => c.status === "open" && c.lineIds.some((l) => gone.has(l)))) {
    writeJson(p.comments, { ...comments, comments: comments.comments.map((c): Comment => (c.status === "open" && c.lineIds.some((l) => gone.has(l)) ? { ...c, status: "superseded", decidedAt: at } : c)) });
  }
  const warnings = added(out).map((w) => w.replace(/^loop checker: /, ""));
  const entry = logPrompt(id, { scope: "script", direction: direction.trim(), note: warnings.length ? `${out.note} Breaks a loop check: ${warnings.join(" ")}` : out.note, changed, after: at });
  return { entry, warnings };
}

// ---------------------------------------------------------------- 3. undo the last script prompt

/** prompts/<n>.json: the loop map and narration from before a script prompt. */
const Snapshot = z.object({ loopmap: LoopMapOutput, narration: NarrationFile });

export function undoPrompt(id: string): { narration: NarrationFile; entry: PromptEntry } {
  const log = readPrompts(id);
  const entry = [...log.entries].reverse().find((e) => e.scope === "script" && !e.undone);
  if (!entry) throw new StoryError("there is no script prompt to undo");
  const narration = readNarration(id);
  if (narration?.lockedAt) throw new StoryError("the script is locked; unlock it first");
  if (narration?.updatedAt !== entry.after) throw new StoryError("the script was edited after that prompt; undoing it would lose those edits");
  const p = storyPaths(id);
  const file = join(p.promptsDir, `${entry.n}.json`);
  if (!existsSync(file)) throw new StoryError(`the script from before prompt ${entry.n} is missing`);
  const snap = readJson(file, Snapshot)!;
  // the script exactly as it was, stamp included: so the prompt before this one can be undone next
  const restored: NarrationFile = { ...snap.narration, lockedAt: null };
  writeJson(p.loopmap, snap.loopmap);
  syncLectureLength(id, snap.loopmap);
  writeJson(p.narration, restored);
  markUndone(id, entry.n);
  return { narration: restored, entry: { ...entry, undone: true } };
}
