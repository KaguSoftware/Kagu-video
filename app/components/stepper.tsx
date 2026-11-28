"use client";
import { PipelineState, type StageState } from "@studio/schema";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/lib/api";
import { STEPS, stageWord, stepHref } from "@/lib/steps";
import { useJobs } from "@/lib/use-jobs";
import { wrap } from "@/lib/wide";
import { StatusMark } from "./status";

/**
 * The nine steps as a numbered index (after legacy/web/components/stage-strip.tsx,
 * set like the Kagu site's "01 / Group" labels): a rule per step, its mono
 * number and name, and a word for its state. Done is a grey rule; out of date
 * is hatched; running sweeps; needs you is white; waiting is a hairline. Any step can be
 * opened, finished or not: a step that can't start yet says what it waits for.
 */
function Rule({ stage }: { stage: StageState }) {
  const stale = stage.status === "done" && stage.stale;
  if (stale) return <span aria-hidden className="hatch block h-0.5 rounded-full" />;
  if (stage.status === "running") {
    return (
      <span aria-hidden className="block h-0.5 overflow-hidden rounded-full bg-line-strong">
        <span className="block h-full w-2/5 rounded-full bg-text" style={{ animation: "sweep 1.8s var(--ease-out-quart) infinite" }} />
      </span>
    );
  }
  const fill = { done: "bg-muted", needs_you: "bg-text", waiting: "bg-line-strong", running: "" }[stage.status];
  return <span aria-hidden className={`block h-0.5 rounded-full ${fill}`} />;
}

export function Stepper({ id, initial, title }: { id: string; initial: PipelineState; title: string }) {
  const pathname = usePathname();
  const [state, setState] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      call(`/projects/${id}/pipeline`, PipelineState)
        .then(setState)
        .catch(() => {});
    }, 250);
  }, [id]);

  const { jobs } = useJobs(id, reload);
  const jobKey = jobs.map((j) => `${j.id}:${j.status}`).join(",");
  // reload when a job starts or ends, when the user acts anywhere in the app, when the route changes, and when the tab comes back
  useEffect(reload, [jobKey, pathname, reload]);
  useEffect(() => {
    window.addEventListener("studio:changed", reload);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("studio:changed", reload);
      window.removeEventListener("focus", reload);
      clearTimeout(timer.current);
    };
  }, [reload]);

  const base = `/p/${id}`;
  const onCast = pathname === `${base}/cast`;
  const done = state.stages.filter((s) => s.status === "done" && !s.stale).length;
  return (
    <div className="border-b border-hairline">
      <div className={`mx-auto ${wrap(pathname)} px-6 pt-5`}>
        <div className="flex items-baseline justify-between gap-6">
          <p className="flex min-w-0 items-baseline gap-3">
            <span className="eyebrow shrink-0 text-faint">Story</span>
            <span className="min-w-0 truncate font-serif text-lg leading-none text-text">{title}</span>
          </p>
          <div className="flex shrink-0 items-baseline gap-6">
            <span className="eyebrow hidden text-faint md:inline">
              <span className="text-text">{String(done).padStart(2, "0")}</span> / {String(STEPS.length).padStart(2, "0")} done
            </span>
            <Link href={`${base}/cast`} aria-current={onCast ? "page" : undefined} className={`link-nav eyebrow ${onCast ? "text-text" : "text-muted hover:text-text"}`}>
              Cast
            </Link>
          </div>
        </div>
        <nav aria-label="Steps" className="mt-4">
          <ol className="-mx-6 flex overflow-x-auto px-6 lg:mx-0 lg:grid lg:grid-cols-9 lg:overflow-visible lg:px-0">
            {STEPS.map((s) => {
              const stage = state.stages.find((x) => x.key === s.key)!;
              const href = stepHref(id, s.key);
              const current = s.path === "" ? pathname === base : pathname.startsWith(href);
              return (
                <li key={s.key} className="min-w-[8.5rem] flex-1 lg:min-w-0">
                  <Link
                    href={href}
                    aria-current={current ? "step" : undefined}
                    title={stage.note}
                    className="group relative block pb-3.5 pr-3"
                  >
                    <Rule stage={stage} />
                    <span className="mt-3 flex items-baseline gap-2">
                      <span className={`eyebrow ${current ? "text-text" : "text-faint"}`}>{String(s.n).padStart(2, "0")}</span>
                      <span className={`eyebrow truncate ${current ? "text-text" : "text-muted group-hover:text-text"}`}>{s.label}</span>
                    </span>
                    <StatusMark stage={stage} className="mt-1 text-xs" />
                    <span className="sr-only">. {stage.note}</span>
                    {current && <span aria-hidden className="absolute inset-x-0 -bottom-px h-px bg-text" />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
        <p role="status" className="sr-only">
          {state.stages.map((s) => `${STEPS.find((x) => x.key === s.key)!.label}: ${stageWord(s)}`).join(". ")}
        </p>
      </div>
    </div>
  );
}
