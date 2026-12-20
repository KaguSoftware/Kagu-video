import { storyPaths } from "@studio/project";
import { Brief, FactCheckOutput } from "@studio/schema";
import { strToU8, zipSync } from "fflate";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { findQuote, lectureText, minutesForLecture, readLecture } from "./lecture";
import { review } from "./review";
import { createLectureProject, generateOptions, pickOption, readBrief, readComments, readLoopMap, writeStory } from "./story";
import { useFakeClaude } from "./test-env";

const env = useFakeClaude();

beforeEach(() => {
  env.reset();
  delete process.env.FAKE_CLAUDE_MODE;
});

const NOTES = [
  "Cell respiration",
  "Glycolysis splits one glucose molecule into two pyruvate molecules in the cytoplasm.",
  "It makes a small net gain of two ATP and does not need oxygen.",
  "\f",
  "The Krebs cycle runs in the mitochondrial matrix and releases carbon dioxide.",
  "The electron transport chain makes most of the ATP, about thirty-four molecules.",
].join("\n");

const file = (name: string, text: string) => ({ name, bytes: strToU8(text) });

// a two-page PDF with real text (built by hand, so the test needs no PDF tool)
const PDF = Buffer.from("JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUiA1IDAgUl0gL0NvdW50IDIgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNyAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAxMjggPj4Kc3RyZWFtCkJUIC9GMSAxMiBUZiA3MiA3MjAgVGQgKFBob3Rvc3ludGhlc2lzIHR1cm5zIGxpZ2h0IGludG8gY2hlbWljYWwgZW5lcmd5IGluc2lkZSB0aGUgY2hsb3JvcGxhc3Qgb2YgZXZlcnkgZ3JlZW4gcGxhbnQgY2VsbC4pIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvUGFnZSAvUGFyZW50IDIgMCBSIC9NZWRpYUJveCBbMCAwIDYxMiA3OTJdIC9Db250ZW50cyA2IDAgUiAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA3IDAgUiA+PiA+PiA+PgplbmRvYmoKNiAwIG9iago8PCAvTGVuZ3RoIDEzMyA+PgpzdHJlYW0KQlQgL0YxIDEyIFRmIDcyIDcyMCBUZCAoVGhlIENhbHZpbiBjeWNsZSBmaXhlcyBjYXJib24gZGlveGlkZSBpbnRvIHN1Z2FyIHVzaW5nIHRoZSBlbmVyZ3kgbWFkZSBpbiB0aGUgbGlnaHQgcmVhY3Rpb25zIGVhcmxpZXIuKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjcgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTIxIDAwMDAwIG4gCjAwMDAwMDAyNDcgMDAwMDAgbiAKMDAwMDAwMDQyNiAwMDAwMCBuIAowMDAwMDAwNTUyIDAwMDAwIG4gCjAwMDAwMDA3MzYgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSA4IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgo4MDYKJSVFT0YK", "base64");

describe("reading a lecture file", () => {
  it("marks every page of a text file split by form feeds", async () => {
    const l = await lectureText("notes.txt", strToU8(NOTES));
    expect(l.sections).toBe(2);
    expect(l.text).toMatch(/^\[section 1\]\nCell respiration/);
    expect(l.text).toContain("[section 2]\nThe Krebs cycle");
  });

  it("reads a PDF page by page", async () => {
    const l = await lectureText("lecture.pdf", new Uint8Array(PDF));
    expect(l.sections).toBe(2);
    expect(l.text).toContain("[page 1]");
    expect(l.text).toContain("[page 2]");
    expect(findQuote(l.text, "The Calvin cycle fixes carbon dioxide into sugar")).toEqual({ where: "page 2" });
  });

  it("reads slides and their speaker notes from a PowerPoint file", async () => {
    const slide = (t: string) => `<p:sld><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sld>`;
    const bytes = zipSync({
      "ppt/slides/slide1.xml": strToU8(slide("Glycolysis splits glucose into two pyruvate molecules in the cytoplasm of the cell")),
      "ppt/slides/slide2.xml": strToU8(slide("The Krebs cycle releases carbon dioxide &amp; makes NADH")),
      "ppt/slides/slide10.xml": strToU8(slide("Summary of respiration")),
      "ppt/notesSlides/notesSlide2.xml": strToU8(slide("It runs in the mitochondrial matrix, twice for every glucose molecule.")),
    });
    const l = await lectureText("deck.pptx", bytes);
    expect(l.sections).toBe(3);
    expect(l.text).toContain("[slide 2]\nThe Krebs cycle releases carbon dioxide & makes NADH\nNotes:\nIt runs in the mitochondrial matrix");
    expect(l.text.indexOf("[slide 3]\nSummary")).toBeGreaterThan(l.text.indexOf("[slide 2]")); // slide10 sorts after slide2
  });

  it("reads a Word file", async () => {
    const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const doc = `<w:document><w:body>${p("Cell respiration turns glucose and oxygen into carbon dioxide, water and ATP for the cell.")}${p("Glycolysis comes first and happens in the cytoplasm without any oxygen at all.")}${p("The Krebs cycle follows it inside the mitochondria.")}</w:body></w:document>`;
    const l = await lectureText("chapter.docx", zipSync({ "word/document.xml": strToU8(doc) }));
    expect(l.text).toContain("Glycolysis comes first");
  });

  it("refuses files it can't read, and files with almost no text", async () => {
    await expect(lectureText("photo.jpg", strToU8("x"))).rejects.toThrow(/not a lecture file/);
    await expect(lectureText("empty.txt", strToU8("Just a title."))).rejects.toThrow(/almost no text/);
  });
});

describe("tracing a quote to the lecture", () => {
  const text = "[page 1]\nThe “first” stage is glyco-\nlysis.\n\n[page 2]\nThe Krebs cycle releases CO2.\n";
  it("finds the page, through curly quotes, case and a word split at a line break", () => {
    expect(findQuote(text, 'the "first" stage is glycolysis')).toEqual({ where: "page 1" });
    expect(findQuote(text, "THE KREBS CYCLE")).toEqual({ where: "page 2" });
  });
  it("finds nothing for words the lecture doesn't have", () => {
    expect(findQuote(text, "the Krebs cycle makes oxygen")).toBeNull();
  });
});

describe("length follows the material", () => {
  it("estimates from the lecture's words with no upper limit", () => {
    expect(minutesForLecture(1000)).toBe(9); // 1,500 spoken words at 170 wpm
    expect(minutesForLecture(20_000)).toBeGreaterThan(150);
    expect(minutesForLecture(10)).toBe(2);
  });
  it("lets a lecture brief run past the 20-minute story limit, but not under two minutes", () => {
    const base = { version: 1, id: "l", sentence: "Explain the lecture", narrative: "lecture", factual: true, format: "youtube", wpm: 170, lecture: { file: "a.pdf", words: 9000, sections: 40, estimate: 80 }, createdAt: "2026-12-19T00:00:00.000Z" };
    expect(Brief.safeParse({ ...base, minutes: 80 }).success).toBe(true);
    expect(Brief.safeParse({ ...base, minutes: 1 }).success).toBe(false);
    expect(Brief.safeParse({ ...base, narrative: "true_story", minutes: 80 }).success).toBe(false);
  });
});

async function lectureStory() {
  const b = await createLectureProject({ narrative: "lecture" }, file("respiration.txt", NOTES));
  await generateOptions(b.id);
  pickOption(b.id, "A");
  await writeStory(b.id);
  env.reset();
  return b.id;
}

describe("a Kagu Learn project", () => {
  it("keeps the file and its text, and gives every story step the lecture", async () => {
    const b = await createLectureProject({ narrative: "lecture" }, file("respiration.txt", NOTES));
    expect(b).toMatchObject({ narrative: "lecture", factual: true, format: "youtube", lecture: { file: "respiration.txt", sections: 2 } });
    expect(b.sentence).toBe('Explain the lecture "Cell respiration"');
    expect(existsSync(join(storyPaths(b.id).dir, "story", "lecture.txt"))).toBe(true);
    expect(readFileSync(join(storyPaths(b.id).dir, "story", "lecture.txt"), "utf8")).toBe(readLecture(b.id));
    await generateOptions(b.id);
    const sent = env.calls()[0]!.input as unknown as { brief: { lecture: { text: string; lengthFollowsMaterial: boolean } } };
    expect(sent.brief.lecture.text).toContain("Glycolysis splits one glucose molecule");
    expect(sent.brief.lecture.lengthFollowsMaterial).toBe(true);
  });

  it("takes the length from the loop map when the material needs more than the first estimate", async () => {
    process.env.FAKE_CLAUDE_MODE = "lecture-stretch";
    const b = await createLectureProject({ narrative: "lecture" }, file("respiration.txt", NOTES));
    await generateOptions(b.id);
    pickOption(b.id, "A");
    await writeStory(b.id);
    const after = readBrief(b.id);
    const words = readLoopMap(b.id)!.loops.reduce((s, l) => s + l.wordBudget, 0);
    expect(after.minutes).toBeGreaterThan(b.minutes);
    expect(Math.abs(Math.round(after.minutes * after.wpm) - words)).toBeLessThanOrEqual(1);
    expect(after.lecture!.estimate).toBe(b.minutes); // what the steps were asked stays put
  });

  it("checks facts against the lecture only: no web, quotes traced to a page, unsupported lines block the lock", async () => {
    const id = await lectureStory();
    const r = await review(id);
    const argv = env.calls().find((c) => c.step === "fact-check")!.argv;
    expect(argv[argv.indexOf("--tools") + 1]).toBe(""); // no WebSearch, no WebFetch
    expect(r.round.facts).toMatchObject({ confirmed: 1, unsupported: 1 });
    const f = FactCheckOutput.parse(JSON.parse(readFileSync(join(storyPaths(id).reviewDir, "factcheck.json"), "utf8")));
    expect(f.claims[0]!.evidence[0]!.where).toBe("section 1");
    const c = readComments(id).comments.find((x) => x.id === "r1-C2")!;
    expect(c).toMatchObject({ source: "factcheck", severity: "blocker" });
    expect(c.title).toMatch(/^Not in the lecture/);
    const trace = JSON.parse(readFileSync(join(storyPaths(id).reviewDir, "lecture-trace.json"), "utf8"));
    expect(Object.keys(trace.lines).length + trace.plainLines.length).toBeGreaterThan(5);
  });

  it("sends back a quote that isn't in the lecture, once", async () => {
    const id = await lectureStory();
    process.env.FAKE_CLAUDE_MODE = "lecture-bad-quote";
    await review(id);
    const facts = env.calls().filter((c) => c.step === "fact-check");
    expect(facts.map((c) => c.isRetry)).toEqual([false, true]);
  });

  it("flags a line the checker skipped as not backed by the lecture", async () => {
    const id = await lectureStory();
    process.env.FAKE_CLAUDE_MODE = "lecture-gap";
    const r = await review(id);
    expect(r.round.facts.unsupported).toBe(2);
    const gap = readComments(id).comments.find((x) => x.message.includes("did not check this line"))!;
    expect(gap.severity).toBe("blocker");
  });
});
