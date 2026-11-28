import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ensureKagu } from "./storyboard";
import { briefForClaude } from "./story";
import { speakerFx } from "./voice-run";

describe("self-branding", () => {
  it("gives Kagu's lines the robot voice, keeps the editor's effects and never strips them", () => {
    const dir = mkdtempSync(join(tmpdir(), "fx-"));
    writeFileSync(join(dir, "fx.json"), JSON.stringify({ version: 1, lines: { "L1.2": [{ preset: "echo_thought" }], "L1.3": [{ preset: "robot" }] } }));
    const fx = speakerFx(dir, [
      { id: "L1.1", speaker: "kagu" },
      { id: "L1.2", speaker: "kagu" },
      { id: "L1.3", speaker: "client" },
      { id: "L1.4" },
    ]);
    expect(fx.lines).toEqual({ "L1.1": [{ preset: "robot" }], "L1.2": [{ preset: "robot" }, { preset: "echo_thought" }], "L1.3": [{ preset: "robot" }] });
    expect(JSON.parse(readFileSync(join(dir, "fx.json"), "utf8"))).toEqual(fx);
    // running again adds nothing twice
    expect(speakerFx(dir, [{ id: "L1.1", speaker: "kagu" }]).lines["L1.1"]).toEqual([{ preset: "robot" }]);
  });

  it("makes sure the cast has exactly one Kagu, drawn as the mark", () => {
    const plan = { cast: [{ id: "owner", name: "Rami", role: "club owner", look: JSON.stringify({ color: "#336699", style: "kagu" }) }] };
    ensureKagu(plan);
    expect(plan.cast.map((c) => [c.id, JSON.parse(c.look).style])).toEqual([["owner", "ink"], ["kagu", "kagu"]]);
    const again = { cast: [{ id: "kagu", name: "The bird", role: "studio", look: "{\"color\":\"#ffffff\"}" }] };
    ensureKagu(again);
    expect(again.cast[0]!.name).toBe("Kagu");
    expect(JSON.parse(again.cast[0]!.look)).toEqual({ color: "#ffffff", style: "kagu" });
  });

  it("tells the writer who Kagu is and what work it can show, only for self-branding briefs", () => {
    const base = { version: 1 as const, id: "x", sentence: "A padel club wants bookings on phones.", factual: false, format: "reel" as const, minutes: 1.25, wpm: 170, notes: "", createdAt: "2026-11-28T00:00:00.000Z" };
    const brand = briefForClaude({ ...base, narrative: "showcase" });
    expect(brand.group).toBe("brand");
    expect(brand).toHaveProperty("kagu.address");
    expect(Object.keys((brand as { showcase: { shots: object } }).showcase.shots)).toContain("tp_app_book");
    expect(briefForClaude({ ...base, narrative: "mystery" })).not.toHaveProperty("showcase");
  });
});
