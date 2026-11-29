import { storyPaths } from "@studio/project";
import { allLines } from "@studio/schema";
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { readScenes } from "./storyboard";
import { reviseScenesEdit } from "./edit-claude";
import { importScript, readPrompts, reviseScript, undoPrompt, wordDiff, wordsOf } from "./prompt";
import { saveNarration } from "./review";
import { createProject, generateOptions, pickOption, readBrief, readLoopMap, readNarration, readPick, writeStory } from "./story";
import { editable } from "./test-edit-fixture";
import { useFakeClaude } from "./test-env";

const env = useFakeClaude();

beforeEach(() => {
  env.reset();
  delete process.env.FAKE_CLAUDE_MODE;
});

const SCRIPT = [
  "Narrator: The keeper climbs the stairs at dusk, like every night for 3 years.",
  "He counts the oil. Drop by drop. [hushed] It was full this morning.",
  "Now half of it is gone, and the storm is coming in fast across the bay.",
  "Somebody is stealing it, and the only other person on the island is the new assistant.",
  "He sets a trap with flour on the stairs and waits all night by the lamp.",
  "In the morning there are footprints in the flour. They are his own.",
  "He has been walking in his sleep, carrying the oil down to the boat, every single night.",
  "And the boat is gone.",
].join("\n");

const joined = (id: string) => allLines(readNarration(id)!).map((l) => l.text).join(" ");

describe("your own script", () => {
  it("creates the project from the script: origin mine, the text kept, the length worked out from its words", () => {
    const b = createProject({ narrative: "mystery", format: "reel", script: SCRIPT });
    expect(b.origin).toBe("mine");
    expect(b.sentence).toBe("The keeper climbs the stairs at dusk, like every night for 3 years.");
    expect(b.minutes).toBeGreaterThanOrEqual(0.5);
    expect(readFileSync(storyPaths(b.id).source, "utf8").trim()).toBe(SCRIPT);
    expect(() => createProject({ narrative: "mystery", format: "reel", script: "word ".repeat(900) })).toThrow(/Reel runs/);
  });

  it("lays it out without changing a word, and writes the pick and loop map the later steps read", async () => {
    const b = createProject({ narrative: "mystery", format: "reel", script: SCRIPT });
    await importScript(b.id);
    expect(env.calls().map((c) => c.step)).toEqual(["import"]);
    expect(wordDiff(wordsOf(SCRIPT), wordsOf(joined(b.id)))).toBeNull();
    expect(readPick(b.id)!.option.hook).toBe(allLines(readNarration(b.id)!)[0]!.text);
    // an own script's loop budgets are the words each loop has
    const n = readNarration(b.id)!;
    expect(readLoopMap(b.id)!.loops.map((l) => l.wordBudget)).toEqual(n.loops.map((l) => l.lines.reduce((s, x) => s + x.text.split(/\s+/).length, 0)));
  });

  it("sends a layout that drops a word back to Claude with the spot that differs", async () => {
    process.env.FAKE_CLAUDE_MODE = "drop-once";
    const b = createProject({ narrative: "mystery", format: "reel", script: SCRIPT });
    await importScript(b.id);
    const calls = env.calls();
    expect(calls.map((c) => c.isRetry)).toEqual([false, true]);
    expect(wordDiff(wordsOf(SCRIPT), wordsOf(joined(b.id)))).toBeNull();
  });

  it("compares words, not layout: numbers may be spelled out, anything else may not change", () => {
    const want = wordsOf("Kagu: It was 1923, & the lamp [softly] went out.");
    expect(wordDiff(want, wordsOf("It was nineteen twenty three, and the lamp went out!"))).toBeNull();
    expect(wordDiff(want, wordsOf("It was nineteen twenty three, and the light went out."))).toMatch(/script says "lamp went out" but your lines say "light went out"/);
    expect(wordDiff(want, wordsOf("It was nineteen twenty three, and the lamp went out for good."))).toMatch(/\(the end\)/);
  });
});

async function written() {
  const b = createProject({ sentence: "A lighthouse keeper finds his oil disappearing every night.", narrative: "mystery", format: "reel", minutes: 1.25 });
  await generateOptions(b.id);
  pickOption(b.id, "A");
  await writeStory(b.id);
  env.reset();
  return b.id;
}

describe("a prompt on the whole script", () => {
  it("applies the change, logs it with the lines it touched, and undoes it", async () => {
    const id = await written();
    const before = readNarration(id)!;
    const { entry } = await reviseScript(id, "make it scarier");
    expect(env.calls().map((c) => c.step)).toEqual(["revise"]);
    expect(env.calls()[0]!.input).toMatchObject({ direction: "make it scarier", earlier: [] });
    expect(entry).toMatchObject({ n: 1, scope: "script", direction: "make it scarier", undone: false });
    expect(entry.changed).toEqual(readNarration(id)!.loops.map((l) => l.lines[0]!.id));
    expect(joined(id)).toContain("make it scarier");

    // the next prompt sees this one
    env.reset();
    await reviseScript(id, "even more");
    expect(env.calls()[0]!.input).toMatchObject({ earlier: [{ asked: "make it scarier" }] });

    undoPrompt(id);
    undoPrompt(id);
    expect(joined(id)).toBe(allLines(before).map((l) => l.text).join(" "));
    expect(readPrompts(id).entries.map((e) => e.undone)).toEqual([true, true]);
    expect(() => undoPrompt(id)).toThrow(/no script prompt to undo/);
  });

  it("never changes a locked line: an answer that does goes back to Claude", async () => {
    const id = await written();
    const n = readNarration(id)!;
    const first = n.loops[0]!.lines[0]!;
    saveNarration(id, { ...n, loops: n.loops.map((l, i) => (i === 0 ? { ...l, lines: l.lines.map((x, j) => (j === 0 ? { ...x, locked: true } : x)) } : l)) });
    process.env.FAKE_CLAUDE_MODE = "unlock-once";
    await reviseScript(id, "punchier");
    expect(env.calls().map((c) => c.isRetry)).toEqual([false, true]);
    const now = allLines(readNarration(id)!).find((l) => l.id === first.id)!;
    expect(now).toMatchObject({ text: first.text, locked: true });
  });

  it("won't undo over edits made after the prompt", async () => {
    const id = await written();
    await reviseScript(id, "shorter");
    const n = readNarration(id)!;
    saveNarration(id, { ...n, loops: n.loops.map((l, i) => (i === 0 ? { ...l, lines: l.lines.map((x, j) => (j === 1 ? { ...x, text: "My own words." } : x)) } : l)) });
    expect(() => undoPrompt(id)).toThrow(/edited after that prompt/);
    expect(existsSync(storyPaths(id).promptsDir)).toBe(true);
  });

  it("keeps the brief's origin for projects written by Claude", async () => {
    const id = await written();
    expect(readBrief(id).origin).toBe("claude");
  });
});

describe("a prompt on the scenes", () => {
  it("changes only the scenes Claude returns, through the storyboard checks, keeping their lines", async () => {
    const id = await editable(env);
    const scenes = readScenes(id)!.scenes;
    const target = scenes[2]!;
    const r = await reviseScenesEdit(id, "more tension", { focus: [target.id], dryRun: true });
    expect(env.calls().map((c) => c.step)).toEqual(["revisescenes"]);
    expect(env.calls()[0]!.input).toMatchObject({ direction: "more tension", focus: [{ id: target.id }] });
    expect(r.changed).toEqual([target.id]);
    expect(r.note).toMatch(/more tension/);
    expect(r.ops).toEqual([expect.objectContaining({ op: "scene.replace", scene: target.id })]);
  });
});
