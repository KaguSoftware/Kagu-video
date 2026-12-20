import type { Metadata } from "next";
import { NARRATIVE_GROUPS, type NarrativeGroup } from "@studio/schema";
import { z } from "zod";
import { Label, RiseTitle } from "@/components/brand";
import { BriefForm } from "./brief-form";

export const metadata: Metadata = { title: "New story" };

/** ?group=story|brand|learn picks the kind of video the form opens on; anything else is ignored. */
const Query = z.object({ group: z.enum(Object.keys(NARRATIVE_GROUPS) as [NarrativeGroup, ...NarrativeGroup[]]).optional().catch(undefined) });

export default async function NewStory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { group } = Query.parse(await searchParams);
  return (
    <div className="mx-auto max-w-[1240px] px-6 pb-32 pt-12 lg:pt-20">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-end">
        <div>
          <Label n={1}>Brief · New story</Label>
          <RiseTitle text="What happens?" className="mt-3 text-hero" />
        </div>
        <p className="max-w-[38ch] text-muted lg:pb-4">
          One sentence is enough.{" "}
          <strong className="font-normal text-text">Claude turns it into three different stories, and you pick the one worth telling.</strong>
        </p>
      </div>
      <BriefForm initialGroup={group} />
    </div>
  );
}
