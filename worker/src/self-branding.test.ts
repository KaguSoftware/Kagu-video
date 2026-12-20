import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ensureKagu, finishAd } from "./storyboard";
import { briefForClaude } from "./story";
import { readFx, setLineFx } from "./voice-run";

describe("self-branding", () => {
  it("puts an effect on every line one speaker says, and takes it off again, leaving word effects", () => {
    const dir = mkdtempSync(join(tmpdir(), "fx-"));
    writeFileSync(join(dir, "fx.json"), JSON.stringify({ version: 1, lines: { "L1.1": [{ preset: "robot" }, { preset: "echo_thought", word: 1 }], "L1.3": [{ preset: "robot" }] } }));
    setLineFx(dir, ["L1.1", "L1.2"], "none");
    expect(readFx(dir).lines).toEqual({ "L1.1": [{ preset: "echo_thought", word: 1 }], "L1.3": [{ preset: "robot" }] });
    setLineFx(dir, ["L1.1", "L1.2"], "giant");
    expect(readFx(dir).lines["L1.2"]).toEqual([{ preset: "giant" }]);
    expect(JSON.parse(readFileSync(join(dir, "fx.json"), "utf8")).lines["L1.1"]).toEqual([{ preset: "giant" }, { preset: "echo_thought", word: 1 }]);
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

  it("ends every ad on the address, and shows only the speaker in a close-up", () => {
    const shot = (o: object) => ({ lineIds: ["L1.1"], flags: [], problems: [], shot: { lineIds: ["L1.1"], camera: "static", caption: "word_pop", chars: [{ id: "client" }, { id: "kagu" }], ...o } });
    const slots = [shot({ camera: "zoom_face" }), shot({ showcase: { motion: "slam" }, caption: "punch" }), shot({})] as unknown as Parameters<typeof finishAd>[0];
    finishAd(slots, () => true);
    expect(slots[0]!.shot!.chars.map((c) => c.id)).toEqual(["kagu"]);
    expect(slots[1]!.shot!.caption).toBe("karaoke");
    expect(slots[2]!.shot!.overlays).toMatchObject([{ style: "title_card", text: "kagusoftware.com", at: "L1.1:0" }]);
  });

  it("tells the writer who Kagu is and what work it can show, only for self-branding briefs", () => {
    const base = { version: 1 as const, id: "x", sentence: "A padel club wants bookings on phones.", factual: false, format: "reel" as const, minutes: 1.25, wpm: 170, notes: "", origin: "claude" as const, lecture: null, createdAt: "2026-11-28T00:00:00.000Z" };
    const brand = briefForClaude({ ...base, narrative: "showcase" });
    expect(brand.group).toBe("brand");
    expect(brand).toHaveProperty("kagu.address");
    expect(Object.keys((brand as { showcase: { shots: object } }).showcase.shots)).toContain("tp_app_book");
    expect(briefForClaude({ ...base, narrative: "mystery" })).not.toHaveProperty("showcase");
  });
});
