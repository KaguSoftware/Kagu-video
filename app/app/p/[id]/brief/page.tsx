"use client";
import { NARRATIVES } from "@studio/schema";
import Link from "next/link";
import { use } from "react";
import { StepHead } from "@/components/step-head";
import { WithProject } from "@/components/with-project";
import { button } from "@/components/ui";
import type { ProjectDetail } from "@/lib/api";
import { ago, minutesLabel } from "@/lib/format";

/** Step 1. The brief is written once, on /new; here it is read back, so any step can point at what the story was asked to be. */
export default function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WithProject id={id} title="Brief">{(p) => <Brief id={id} p={p} />}</WithProject>;
}

function Brief({ id, p }: { id: string; p: ProjectDetail }) {
  const b = p.brief;
  const rows: [string, string][] = [
    ["Narrative", NARRATIVES[b.narrative].label],
    ["Format", b.format === "reel" ? "Reel, vertical" : "YouTube, 16:9"],
    ["Length", `${minutesLabel(b.minutes)}, about ${p.budget.toLocaleString("en-GB")} words at ${p.wpm} words a minute`],
    ["Kind", b.lecture ? "Lecture explainer, checked against the lecture only" : b.factual ? "True story, fact-checked" : "Fiction"],
    ...(b.lecture ? ([["Lecture", `${b.lecture.file}, ${b.lecture.words.toLocaleString("en-GB")} words over ${b.lecture.sections} ${b.lecture.sections === 1 ? "section" : "pages or slides"}`]] as [string, string][]) : []),
    ["Written", ago(b.createdAt)],
    ...(b.notes ? ([["Direction", b.notes]] as [string, string][]) : []),
  ];
  return (
    <div className="mx-auto max-w-[1240px] px-6 pb-24 pt-12">
      <StepHead stepKey="brief" stage={p.pipeline.stages[0]!} title="The brief">
        <Link href="/new" className={button.secondary}>Start another story</Link>
      </StepHead>
      <section aria-labelledby="sentence-h" className="mt-12 max-w-3xl">
        <h2 id="sentence-h" className="eyebrow text-muted">The sentence</h2>
        <p className="title-card mt-3 text-title">{b.sentence}</p>
        <dl className="mt-10 grid border-t border-hairline sm:grid-cols-[9rem_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="eyebrow border-b border-hairline pb-0 pt-4 text-muted sm:pb-4">{k}</dt>
              <dd className="border-b border-hairline pb-4 pt-1 text-text sm:pt-3.5">{v}</dd>
            </div>
          ))}
        </dl>
        <Link href={`/p/${id}`} className={`${button.primary} mt-10`}>Go to the story</Link>
      </section>
    </div>
  );
}
