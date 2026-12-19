import { countWords, type Speaker } from "@studio/schema";

/**
 * What an ad's script must do to sound like one (docs/ADS.md), checked by code
 * on a self-branding narration. Messages go back to Claude for one rewrite.
 */
export const AD_RULES = {
  /** the brand is said aloud in about the first 5 seconds */
  brandWithinWords: 16,
  /** a hook is one breath */
  hookWords: 10,
  /** lines under this many words are read in isolation and lose the speaker's voice */
  shortLine: 4,
  maxShortLines: 2,
  longLine: 16,
} as const;

/** The story rules an ad still answers to: its length, and words the voice can say. Plants, head fakes and rehooks are for stories. */
export const AD_KEEPS = new Set(["loop-missing", "loop-unknown", "budget-total", "digits", "symbol"]);

export function checkAd(lines: { id: string; text: string; speaker: Speaker }[]): string[] {
  const out: string[] = [];
  const first = lines[0];
  const last = lines.at(-1);
  if (!first || !last) return out;
  if (first.speaker !== "kagu" || countWords(first.text) > AD_RULES.hookWords) out.push(`${first.id}: the hook is Kagu's, in ${AD_RULES.hookWords} words or fewer.`);
  const opening = lines.map((l) => l.text).join(" ").split(/\s+/).slice(0, AD_RULES.brandWithinWords).join(" ");
  if (!/\bkagu\b/i.test(opening)) out.push(`"Kagu" is not said in the first ${AD_RULES.brandWithinWords} words (about 5 seconds). Say the name in one of the first lines, naturally.`);
  if (last.speaker !== "kagu" || !/kagu ?software dot com/i.test(last.text)) out.push(`${last.id}: the last line is Kagu telling the viewer what to do next, with the address said as "kagu software dot com".`);
  const short = lines.filter((l) => countWords(l.text) < AD_RULES.shortLine);
  if (short.length > AD_RULES.maxShortLines) out.push(`${short.map((l) => l.id).join(", ")} are under ${AD_RULES.shortLine} words. At most ${AD_RULES.maxShortLines} lines may be: make the others whole spoken sentences, joining fragments where they belong together.`);
  for (const l of lines) if (countWords(l.text) > AD_RULES.longLine) out.push(`${l.id} is ${countWords(l.text)} words; an ad line is ${AD_RULES.longLine} at most.`);
  return out;
}
