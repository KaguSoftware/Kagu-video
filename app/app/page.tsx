"use client";
import Link from "next/link";
import type { CSSProperties } from "react";
import { NARRATIVES, type StageState } from "@studio/schema";
import { Gate, useLoaded } from "@/components/with-project";
import { button } from "@/components/ui";
import { Label, RowArrow } from "@/components/brand";
import { AsciiWord } from "@/components/ascii/AsciiWord";
import { AsciiLogo } from "@/components/ascii/AsciiLogo";
import { StatusMark } from "@/components/status";
import { type ProjectSummary, loadProjects } from "@/lib/api";
import { ago, minutesLabel } from "@/lib/format";
import { STEPS, stepHref, stepOf } from "@/lib/steps";

export default function Home() {
  const loaded = useLoaded(loadProjects, []);
  return <Gate loaded={loaded}>{(projects) => <Stories projects={projects} />}</Gate>;
}

const finished = (p: ProjectSummary) => p.pipeline.stages.every((x) => (x.status === "done" && !x.stale) || x.key === "editor");

/** Nine tiny rules, one per step, in the same vocabulary as the stepper: where a story is, at a glance. */
function Track({ stages }: { stages: StageState[] }) {
  return (
    <span aria-hidden className="flex gap-1">
      {STEPS.map((s) => {
        const st = stages.find((x) => x.key === s.key)!;
        const cls = st.status === "done" && st.stale ? "hatch" : { done: "bg-muted", needs_you: "bg-text", running: "bg-text motion-safe:animate-pulse", waiting: "bg-line-strong" }[st.status];
        return <span key={s.key} className={`h-0.5 w-3.5 rounded-full ${cls}`} />;
      })}
    </span>
  );
}

function Stories({ projects }: { projects: ProjectSummary[] }) {
  const open = projects.filter((p) => !finished(p)).length;
  const waiting = projects.filter((p) => p.pipeline.stages.find((x) => x.key === p.pipeline.current)?.status === "needs_you").length;

  return (
    <div className="mx-auto max-w-[1240px] px-6 pb-32">
      {/* Opener, as on the site's Work page: the word in ASCII, the promise beside it in two tones. */}
      <section className="grid items-end gap-x-14 gap-y-8 pb-12 pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:pb-16 lg:pt-20">
        <h1 className="min-w-0">
          <span className="sr-only">Stories</span>
          <AsciiWord word="STORIES" className="[--aw-max:clamp(84px,13vw,200px)]" />
        </h1>
        <div className="enter" style={{ "--i": 2 } as CSSProperties}>
          <p className="max-w-[40ch] text-lg leading-relaxed text-muted">
            One sentence in, a finished story out.{" "}
            <strong className="font-normal text-text">Claude writes it, the critic reads every line, you make the calls.</strong>
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/new" className={button.primary}>New story</Link>
            {projects.length > 0 && (
              <p className="font-mono text-[0.6875rem] tracking-[0.04em] text-faint">
                {projects.length} {projects.length === 1 ? "story" : "stories"}
                {open > 0 && <> · {open} in progress</>}
                {waiting > 0 && <> · <span className="text-text">{waiting} waiting on you</span></>}
              </p>
            )}
          </div>
        </div>
      </section>

      {projects.length === 0 ? <Empty /> : <Index projects={projects} />}
    </div>
  );
}

function Index({ projects }: { projects: ProjectSummary[] }) {
  return (
    <section aria-labelledby="stories-h">
      <div className="mb-6 flex items-baseline justify-between gap-6">
        <h2 id="stories-h"><Label n={1}>Your stories</Label></h2>
        <span className="eyebrow hidden text-faint sm:block">Latest first</span>
      </div>
      <ol className="border-t border-line-strong">
        {projects.map((p, i) => {
          const stage = p.pipeline.stages.find((x) => x.key === p.pipeline.current)!;
          const step = stepOf(stage.key);
          const done = finished(p);
          return (
            <li key={p.id} className="enter" style={{ "--i": Math.min(i + 3, 10) } as CSSProperties}>
              <Link
                href={stepHref(p.id, p.pipeline.current)}
                className="group grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-hairline py-7 transition-[padding,background-color] duration-300 ease-soft hover:bg-[linear-gradient(90deg,oklch(1_0_0/0.04),transparent_60%)] lg:grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,14rem)_minmax(0,13rem)_2.5rem] lg:gap-x-6 lg:hover:pl-3"
              >
                <span className="eyebrow self-start pt-3 text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <span className="title-card block truncate pb-[0.2em] text-[clamp(1.6rem,2.6vw,2.6rem)] leading-[1.1]">{p.title ?? p.brief.sentence}</span>
                  {p.title && <span className="mt-1 block truncate text-sm text-faint">{p.brief.sentence}</span>}
                </span>
                <span className="col-start-2 flex min-w-0 flex-col gap-1 lg:col-start-auto">
                  <span className="eyebrow text-muted">{p.brief.format === "reel" ? "Reel 9:16" : "YouTube 16:9"} · {minutesLabel(p.brief.minutes)}</span>
                  <span className="text-[0.95rem] text-text/85">{NARRATIVES[p.brief.narrative].label}</span>
                </span>
                <span className="col-start-2 flex min-w-0 flex-col gap-1.5 lg:col-start-auto">
                  <Track stages={p.pipeline.stages} />
                  <span className="eyebrow text-muted">
                    {done ? "Exported" : <><span className="text-text">{String(step.n).padStart(2, "0")}</span> / {step.label}</>}
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <StatusMark stage={stage} />
                    <span className="text-faint">· {ago(p.updatedAt)}</span>
                  </span>
                </span>
                <RowArrow className="hidden lg:grid" />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const HOW: [string, string][] = [
  ["Write one sentence", "A premise, a true event, a \"what if\". Pick how it's told and how long it runs."],
  ["Pick a story", "Claude writes three master loops. You choose the one worth telling."],
  ["Shape the script", "The critic and the fact-checker pin findings to lines. Accept, reject, rewrite, lock."],
  ["Voice, draw, render", "This computer voices it, Claude storyboards it, the render draws it. Fix anything in the editor."],
];

function Empty() {
  return (
    <section aria-labelledby="empty-h" className="grid gap-x-14 gap-y-10 border-t border-line-strong pt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <Label n={1}>No stories yet</Label>
        <h2 id="empty-h" className="title-card mt-3 text-marquee">Start with a sentence.</h2>
        <div className="mt-8 h-40 w-full max-w-sm">
          <AsciiLogo />
        </div>
      </div>
      <ol className="self-start border-t border-hairline lg:mt-9">
        {HOW.map(([t, d], i) => (
          <li key={t} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 border-b border-hairline py-6 sm:grid-cols-[2.75rem_13rem_minmax(0,1fr)]">
            <span className="eyebrow pt-1 text-muted">{String(i + 1).padStart(2, "0")}</span>
            <span className="font-serif text-xl leading-tight text-text">{t}</span>
            <span className="col-start-2 text-muted sm:col-start-auto">{d}</span>
          </li>
        ))}
        <li className="pt-8">
          <Link href="/new" className={button.primary}>Write the first one</Link>
        </li>
      </ol>
    </section>
  );
}
