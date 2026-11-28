import type { StageState } from "@studio/schema";
import { STEPS } from "@/lib/steps";
import { Label, RiseTitle } from "./brand";
import { StatusMark } from "./status";

const WHO = { You: "Your call", Claude: "Claude writes", Local: "Runs on this computer" } as const;

/**
 * The top of every step page, set like a Kagu Software section opener
 * ("01 / Group", a serif title, a muted line): the step number and who acts,
 * the title rising in, then the state (word and glyph) and what to do about
 * it. Actions sit on the right.
 */
export function StepHead({ stepKey, stage, title, children }: { stepKey: StageState["key"]; stage: StageState; title: string; children?: React.ReactNode }) {
  const step = STEPS.find((s) => s.key === stepKey)!;
  return (
    <header className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div className="min-w-0 max-w-3xl">
        <Label n={step.n}>{step.label} · {WHO[step.who]}</Label>
        <RiseTitle text={title} className="mt-3 text-marquee" />
        <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <StatusMark stage={stage} />
          <span className="text-muted">{stage.note}</span>
        </p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

/** A quiet stack for the job bar and its error, sticky under the header while something runs. */
export function JobBar({ live, children }: { live: boolean; children: React.ReactNode }) {
  return <div className={`${live ? "glass sticky top-[72px] z-20 rounded-lg px-5 py-3.5" : ""} mt-10 space-y-4 empty:hidden`}>{children}</div>;
}
