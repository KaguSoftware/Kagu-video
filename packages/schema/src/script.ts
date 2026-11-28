import { z } from "zod";
import { LineId } from "./scene";

/**
 * Narration lines (docs/PLAN.md section 3). The full story format with loops,
 * stakes and head fakes arrives in Phase 2; Phase 0 only needs lines, so the
 * sample's captions have text to show.
 */

/**
 * Who says a line. Story videos have one narrator. Self-branding videos are a
 * dialogue: "kagu" (the Kagu mark, voiced with the robot effect) and "client"
 * (the person who wants something built, in the plain voice).
 */
export const SPEAKERS = {
  narrator: "The narrator. Every line of a story video.",
  kagu: "Kagu, the talking Kagu mark: the studio itself. Confident, quick, a little cheeky. Voiced with the robot effect.",
  client: "The client: someone who needs something built. Plain and human.",
} as const;
export type Speaker = keyof typeof SPEAKERS;
export const Speaker = z.enum(Object.keys(SPEAKERS) as [Speaker, ...Speaker[]]);

export const Line = z.strictObject({
  id: LineId,
  text: z.string().min(1),
  energy: z.int().min(1).max(5),
  delivery: z.string(),
  /** absent = narrator */
  speaker: Speaker.optional(),
});

export const ScriptFile = z.strictObject({
  version: z.literal(1),
  lines: z.array(Line).min(1),
});

export type Line = z.infer<typeof Line>;
export type ScriptFile = z.infer<typeof ScriptFile>;
