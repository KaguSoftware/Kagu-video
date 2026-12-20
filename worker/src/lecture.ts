/**
 * Kagu Learn: the lecture file a video explains.
 *
 * The file Majed sends (PDF, PowerPoint, Word, text or Markdown) is kept as he
 * sent it (story/lecture.<ext>) and turned into plain text with a mark before
 * every page or slide (story/lecture.txt):
 *
 *   [page 3]
 *   The mitochondrion is the site of aerobic respiration…
 *
 * Every story step sees that text (briefForClaude), and the fact check works
 * from it alone: no web search, no outside knowledge. Each claim quotes the
 * lecture, and code finds the quote in the text before the claim counts as
 * backed (findQuote), so a fact can always be traced to a page or slide.
 */
import { storyPaths } from "@studio/project";
import { countWords, DEFAULT_WPM, LECTURE_MIN_MINUTES } from "@studio/schema";
import { unzipSync, strFromU8 } from "fflate";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

export class LectureError extends Error {
  override name = "LectureError";
}

/** The kinds of file a lecture can be. */
export const LECTURE_TYPES = [".pdf", ".pptx", ".docx", ".txt", ".md"] as const;
export type LectureType = (typeof LECTURE_TYPES)[number];
/** Big enough for a long slide deck with pictures; the text is what matters. */
export const MAX_LECTURE_BYTES = 40 * 1024 * 1024;

export type LectureText = { text: string; words: number; sections: number };

export const lecturePaths = (id: string) => {
  const dir = join(storyPaths(id).dir, "story");
  return { dir, text: join(dir, "lecture.txt"), original: (ext: string) => join(dir, `lecture${ext}`) };
};

/** The lecture's text with its marks, or null when the project has none. */
export function readLecture(id: string): string | null {
  const f = lecturePaths(id).text;
  return existsSync(f) ? readFileSync(f, "utf8") : null;
}

function typeOf(name: string): LectureType {
  const ext = extname(name).toLowerCase();
  if (!(LECTURE_TYPES as readonly string[]).includes(ext)) throw new LectureError(`"${name}" is not a lecture file this can read. Send a ${LECTURE_TYPES.join(", ")} file.`);
  return ext as LectureType;
}

const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** The text of an Office XML part: one line per paragraph, runs joined. */
function xmlParagraphs(xml: string, para: string, run: string): string[] {
  const out: string[] = [];
  for (const p of xml.split(new RegExp(`</${para}>`))) {
    const runs = [...p.matchAll(new RegExp(`<${run}(?:\\s[^>]*)?>([^<]*)</${run}>`, "g"))].map((m) => decodeXml(m[1]!));
    const line = runs.join("").replace(/\s+/g, " ").trim();
    if (line) out.push(line);
  }
  return out;
}

function unzip(bytes: Uint8Array, what: string): Record<string, Uint8Array> {
  try {
    return unzipSync(bytes);
  } catch {
    throw new LectureError(`the ${what} file could not be opened; save it again and resend it`);
  }
}

function pptxSections(bytes: Uint8Array): string[][] {
  const files = unzip(bytes, "PowerPoint");
  const num = (k: string) => Number(/(\d+)\.xml$/.exec(k)?.[1] ?? 0);
  const slides = Object.keys(files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => num(a) - num(b));
  return slides.map((k) => {
    const lines = xmlParagraphs(strFromU8(files[k]!), "a:p", "a:t");
    // speaker notes often hold the actual explanation
    const notes = files[`ppt/notesSlides/notesSlide${num(k)}.xml`];
    const noteLines = notes ? xmlParagraphs(strFromU8(notes), "a:p", "a:t").filter((l) => !/^\d+$/.test(l)) : [];
    return noteLines.length ? [...lines, "Notes:", ...noteLines] : lines;
  });
}

function docxSections(bytes: Uint8Array): string[][] {
  const files = unzip(bytes, "Word");
  const doc = files["word/document.xml"];
  if (!doc) throw new LectureError("the Word file has no document in it");
  // Word has no fixed pages in the file; explicit page breaks split it, otherwise it is one section
  return strFromU8(doc)
    .split(/<w:br [^>]*w:type="page"[^>]*\/>|<w:lastRenderedPageBreak\/>/)
    .map((part) => xmlParagraphs(part, "w:p", "w:t"));
}

async function pdfSections(bytes: Uint8Array): Promise<string[][]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(bytes);
    pages = (await extractText(pdf, { mergePages: false })).text as string[];
  } catch (e) {
    throw new LectureError(`the PDF could not be read (${(e as Error).message}); save it again and resend it`);
  }
  return pages.map((p) => p.split(/\n+/).map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean));
}

function textSections(bytes: Uint8Array): string[][] {
  const text = Buffer.from(bytes).toString("utf8").replace(/\r\n?/g, "\n");
  // a form feed is a page break; otherwise the whole file is one section
  return text.split("\f").map((part) => part.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim()));
}

/** Plain text with a mark per page or slide. Empty pages keep their number, so marks match the file. */
export async function lectureText(name: string, bytes: Uint8Array): Promise<LectureText> {
  if (bytes.byteLength > MAX_LECTURE_BYTES) throw new LectureError(`the lecture file is ${Math.round(bytes.byteLength / 1024 / 1024)} MB; the limit is ${MAX_LECTURE_BYTES / 1024 / 1024} MB`);
  const type = typeOf(name);
  const sections = type === ".pdf" ? await pdfSections(bytes) : type === ".pptx" ? pptxSections(bytes) : type === ".docx" ? docxSections(bytes) : textSections(bytes);
  const mark = type === ".pptx" ? "slide" : type === ".pdf" ? "page" : "section";
  const many = sections.length > 1;
  const text = sections
    .map((lines, i) => (many || type === ".pptx" || type === ".pdf" ? [`[${mark} ${i + 1}]`, ...lines] : lines).join("\n"))
    .join("\n\n")
    .trim();
  const words = countWords(text.replace(/^\[(page|slide|section) \d+\]$/gm, ""));
  if (words < 30) {
    throw new LectureError(
      type === ".pdf"
        ? "the PDF has almost no text in it (it may be scanned pictures of pages). Send a PDF with real text, or the slides or notes it came from."
        : "the lecture file has almost no text in it",
    );
  }
  return { text: `${text}\n`, words, sections: sections.length };
}

/** Saves the file as sent and its text; returns the text. */
export async function saveLecture(id: string, name: string, bytes: Uint8Array): Promise<LectureText> {
  const lecture = await lectureText(name, bytes);
  const p = lecturePaths(id);
  mkdirSync(p.dir, { recursive: true });
  writeFileSync(p.original(typeOf(name)), bytes);
  writeFileSync(p.text, lecture.text);
  return lecture;
}

/**
 * How long the explanation runs: what the material needs, with no upper limit.
 * Lecture text is dense (slides are bullet points, notes are terse), so an
 * explanation in plain spoken words runs longer than the lecture: about one
 * and a half spoken words per lecture word, to the nearest half minute.
 * The loop map can still stretch it (planLength in story.ts).
 */
export function minutesForLecture(words: number, wpm: number = DEFAULT_WPM): number {
  const spoken = words * 1.5;
  return Math.max(LECTURE_MIN_MINUTES, Math.round((spoken / wpm) * 2) / 2);
}

// ---------------------------------------------------------------- tracing a quote

/** Folds what PDF extraction and typing change: case, spacing, curly quotes, dashes, hyphenated line breaks. */
export function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/…/g, "...")
    .replace(/-\s*\n\s*/g, "")
    .replace(/^\[(page|slide|section) \d+\]$/gm, " ")
    .replace(/[^\p{L}\p{N}%$.,;:'"()+=<>/-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Located = { where: string };

/** The page or slide a quote stands on, or null when the lecture doesn't contain it. */
export function findQuote(lecture: string, quote: string): Located | null {
  const q = normalise(quote);
  if (q.length < 3) return null;
  // walk the sections so a match can name its mark; a quote may also run across a page break
  const parts = lecture.split(/^(?=\[(?:page|slide|section) \d+\]$)/m);
  for (const part of parts) {
    if (normalise(part).includes(q)) return { where: /^\[((?:page|slide|section) \d+)\]$/m.exec(part)?.[1] ?? "the lecture" };
  }
  if (normalise(lecture).includes(q)) return { where: "across a page break" };
  return null;
}
