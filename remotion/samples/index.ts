import type { RawProject } from "@studio/schema";
import lighthouseScenes from "./lighthouse/scenes.json";
import lighthouseScript from "./lighthouse/script.json";
import lighthouseTiming from "./lighthouse/timing.json";
import kaguPadelAdScenes from "./kagu_padel_ad/scenes.json";
import kaguPadelAdScript from "./kagu_padel_ad/script.json";
import kaguPadelAdTiming from "./kagu_padel_ad/timing.json";

/** Hand-written sample projects (Phase 0). Raw JSON: validated before use. */
export const SAMPLES = {
  lighthouse: { scenes: lighthouseScenes, script: lighthouseScript, timing: lighthouseTiming },
  /** Self-branding: the Kagu mark and a client, then a montage of the real Touch Padel app and site. */
  kagu_padel_ad: { scenes: kaguPadelAdScenes, script: kaguPadelAdScript, timing: kaguPadelAdTiming },
} satisfies Record<string, RawProject>;

export type SampleId = keyof typeof SAMPLES;

/** Remotion composition id for a sample: "lighthouse" → "Lighthouse". */
export const compositionId = (id: string) => id.replace(/(^|[-_])(\w)/g, (_, __, c: string) => c.toUpperCase());
