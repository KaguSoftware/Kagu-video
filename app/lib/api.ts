/**
 * What the worker answers, checked with zod (the app trusts nothing that
 * crosses a process boundary). The browser calls the worker on this computer
 * directly (lib/worker-url.ts).
 */
import { Brief, CastId, CastMember, Comment, FactCheckOutput, FxPreset, LoopMapOutput, MasterOptionsOutput, MixResult, NarrationFile, PickFile, PipelineState, PromptEntry, ReelCutFile, ReelRecord, RenderRecord, ReviewRound, SceneFile, StepName, StoryboardFile, VarietyFile, VarietyReport } from "@studio/schema";
import { z } from "zod";
import { WORKER_URL } from "./worker-url";

export const Job = z.object({
  id: z.string(),
  project: z.string(),
  kind: z.enum(["options", "write", "import", "revise", "revisescenes", "review", "fix", "rewrite", "storyboard", "voice", "mix", "render", "export", "edit", "rollback", "regenerate", "beat", "fixscenes", "reelcut", "reelexport", "customshot"]),
  label: z.string(),
  status: z.enum(["queued", "waiting", "running", "done", "failed", "cancelled"]),
  createdAt: z.number(),
  startedAt: z.number().optional(),
  finishedAt: z.number().optional(),
  error: z.string().optional(),
  steps: z.partialRecord(StepName, z.object({ phase: z.enum(["running", "done", "skipped"]), startedAt: z.number(), finishedAt: z.number().optional(), estimateMs: z.number().optional(), attempt: z.number() })),
  /** voice, mix, render and export report how far along they are */
  progress: z.object({ label: z.string(), done: z.number(), total: z.number(), detail: z.string().optional() }).optional(),
});
export type Job = z.infer<typeof Job>;

const Totals = z.object({ calls: z.number(), failed: z.number(), inputTokens: z.number(), outputTokens: z.number(), cacheReadTokens: z.number(), cacheWriteTokens: z.number(), webSearches: z.number(), durationMs: z.number(), costUsd: z.number() });

export const ProjectSummary = z.object({
  id: z.string(),
  brief: Brief,
  state: z.enum(["brief", "options", "writing", "script", "locked"]),
  title: z.string().nullable(),
  lockedAt: z.string().nullable(),
  updatedAt: z.string(),
  budget: z.number(),
  wpm: z.number(),
  pipeline: PipelineState,
});
export type ProjectSummary = z.infer<typeof ProjectSummary>;

export const ProjectDetail = ProjectSummary.extend({
  options: MasterOptionsOutput.nullable(),
  pick: PickFile.nullable(),
  loopmap: LoopMapOutput.nullable(),
  narration: NarrationFile.nullable(),
  comments: z.array(Comment),
  history: z.array(ReviewRound),
  factcheck: FactCheckOutput.nullable(),
  steps: z.record(z.string(), z.object({ inputHash: z.string(), finishedAt: z.string() })),
  usage: z.object({ total: Totals, byStep: z.record(z.string(), Totals) }),
  jobs: z.array(Job),
  /** what was asked in the prompt box (script and scenes), oldest first */
  prompts: z.array(PromptEntry).default([]),
});
export type ProjectDetail = z.infer<typeof ProjectDetail>;

export class WorkerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Status of a WorkerError when nothing answered: the helper isn't running on this computer (or the browser blocked it). */
export const OFFLINE = 0;

/** A request to the worker, validated. */
export async function call<T extends z.ZodType>(path: string, schema: T, init?: { method?: string; body?: unknown }): Promise<z.output<T>> {
  let res: Response;
  try {
    res = await fetch(WORKER_URL + path, {
      method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
      headers: { "content-type": "application/json" },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new WorkerError("The Kagu Video helper isn't running on this computer.", OFFLINE);
  }
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new WorkerError((data as { error?: string }).error ?? `The worker answered ${res.status}`, res.status);
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new WorkerError(`The worker sent something unexpected: ${parsed.error.issues[0]?.message ?? ""}`, 502);
  // anything that wrote something may have moved a step: the stepper listens
  if ((init?.method ?? (init?.body !== undefined ? "POST" : "GET")) !== "GET" && typeof window !== "undefined") window.dispatchEvent(new Event("studio:changed"));
  return parsed.data;
}

/** A project's file from the worker (the player seeks with byte ranges). Only renders, takes and the mixed track are served. */
export const fileUrl = (id: string, rel: string, download = false) => `${WORKER_URL}/projects/${id}/file/${rel}${download ? "?download=1" : ""}`;

export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; offline: boolean };

/** A read that reports failure as a value, for pages that show an offline screen instead of throwing. */
export async function load<T extends z.ZodType>(path: string, schema: T): Promise<Loaded<z.output<T>>> {
  try {
    return { ok: true, data: await call(path, schema) };
  } catch (e) {
    const err = e as Error;
    return { ok: false, error: err.message, offline: e instanceof WorkerError && e.status === OFFLINE };
  }
}

export const loadProjects = () => load("/projects", z.array(ProjectSummary));
export const loadProject = (id: string) => load(`/projects/${encodeURIComponent(id)}`, ProjectDetail);

// ---------------------------------------------------------------- phase 3 pages

export const VoiceState = z.object({
  voice: z
    .object({
      engine: z.object({ name: z.string(), revision: z.string(), device: z.string() }),
      reference: z.string(),
      /** the narrator's voice in the track, and whether a speaker's picked voice differs until the voice runs again */
      voiceId: z.string(),
      voicesChanged: z.boolean(),
      track: z.object({ file: z.string(), duration: z.number(), loudness: z.object({ integratedLufs: z.number(), truePeakDbtp: z.number(), targetLufs: z.number() }) }),
      lines: z.array(
        z.object({
          id: z.string(),
          text: z.string(),
          /** narrator, kagu or client */
          speaker: z.string(),
          /** read by a stock voice: energy sets the pace, a retake barely changes it */
          stock: z.boolean(),
          energy: z.number(),
          offset: z.number(),
          duration: z.number(),
          file: z.string(),
          quality: z.object({ status: z.enum(["ok", "warn", "fail"]), wer: z.number(), heard: z.string(), issues: z.array(z.string()), attempts: z.number() }),
          retake: z.object({ seed: z.number().optional(), energy: z.number().optional() }).nullable(),
          /** the whole-line voice effect, and how many single words carry one (set in the editor) */
          fx: FxPreset.nullable(),
          wordFx: z.number(),
        }),
      ),
    })
    .nullable(),
});
export type VoiceState = z.infer<typeof VoiceState>;

/** The narrators on offer on this computer (worker/src/voices-api.ts). */
export const VoiceOption = z.object({ id: z.string(), kind: z.enum(["builtin", "stock"]), label: z.string(), detail: z.string(), note: z.string().optional() });
export type VoiceOption = z.infer<typeof VoiceOption>;
export const VoicesList = z.object({ voices: z.array(VoiceOption) });
/** Who speaks in the script, the voice picked for each, and the voice each was read with in the track (null: not voiced yet). */
export const VoiceChoice = z.object({ cast: z.array(z.string()), picked: z.record(z.string(), z.string()), voiced: z.record(z.string(), z.string()).nullable() });
export type VoiceChoice = z.infer<typeof VoiceChoice>;
export const VoicePreview = z.object({ file: z.string(), text: z.string(), duration: z.number() });


export const StoryboardState = z.object({ storyboard: StoryboardFile.nullable() });
export const ScenesState = z.object({ scenes: SceneFile.nullable() });
/** The variety guard: the report as the project is now, and what its last storyboard run asked for and changed. */
export const VarietyState = z.object({ report: VarietyReport.nullable(), storyboard: VarietyFile.nullable() });
export type VarietyState = z.infer<typeof VarietyState>;
export const CastState = z.object({ cast: z.record(CastId, CastMember).nullable() });
export const MixState = z.object({ mix: MixResult.nullable() });
export const RendersState = z.object({ preview: RenderRecord.nullable(), export: RenderRecord.nullable() });

/** The Reel export of a project (9:16), whether it is out of date, and how Reel cuts and long videos are linked. */
export const ReelState = z.object({
  format: z.enum(["youtube", "reel"]),
  links: z.object({
    cutFrom: ReelCutFile.nullable(),
    reels: z.array(z.object({ id: z.string(), seconds: z.number().nullable(), loopId: z.string(), createdAt: z.string() })),
  }),
  reel: ReelRecord.nullable(),
  stale: z.boolean(),
});
export type ReelState = z.infer<typeof ReelState>;

export const JobResponse = z.object({ job: Job }).loose();
export type StoryboardState = z.infer<typeof StoryboardState>;
export type ScenesState = z.infer<typeof ScenesState>;
export type CastState = z.infer<typeof CastState>;
export type RendersState = z.infer<typeof RendersState>;
export type MixState = z.infer<typeof MixState>;
