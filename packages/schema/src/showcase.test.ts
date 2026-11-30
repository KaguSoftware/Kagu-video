import { describe, expect, it } from "vitest";
import { SceneFile } from "./scene";
import { ShowcaseInScene, SHOWCASE_SHOTS } from "./showcase";
import { NARRATIVES, NarrationFile, isBrand, narrationToScript } from "./story";
import { lowPolyGaps } from "./style";

describe("showcase", () => {
  it("takes real shots and checks each motion has the screens it shows", () => {
    expect(ShowcaseInScene.safeParse({ motion: "fan", shots: ["tp_app_book", "tp_app_pick_time", "tp_app_hold"] }).success).toBe(true);
    expect(ShowcaseInScene.safeParse({ motion: "orbit", shots: ["tp_web_hero"] }).error?.issues[0]?.message).toMatch(/phone shot/);
    expect(ShowcaseInScene.safeParse({ motion: "split", shots: ["tp_app_book"] }).error?.issues[0]?.message).toMatch(/one of each/);
    expect(ShowcaseInScene.safeParse({ motion: "scroll", shots: ["tp_web_hero"] }).error?.issues[0]?.message).toMatch(/long page/);
    expect(ShowcaseInScene.safeParse({ motion: "flick", shots: ["tp_app_nope"] }).error?.issues[0]?.message).toMatch(/unknown showcase shot "tp_app_nope"/);
  });

  it("shows the operator (desktop shots) wherever a window goes, never as a phone", () => {
    expect(ShowcaseInScene.safeParse({ motion: "browser", shots: ["tp_op_floor", "tp_op_money_in"] }).success).toBe(true);
    expect(ShowcaseInScene.safeParse({ motion: "split", shots: ["tp_app_book", "tp_op_till"] }).success).toBe(true);
    expect(ShowcaseInScene.safeParse({ motion: "orbit", shots: ["tp_op_overview"] }).error?.issues[0]?.message).toMatch(/phone shot/);
    expect(ShowcaseInScene.safeParse({ motion: "scroll", shots: ["tp_op_overview"] }).error?.issues[0]?.message).toMatch(/long page/);
  });

  it("lists only screens that exist as files under remotion/public/showcase", async () => {
    const { existsSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const root = fileURLToPath(new URL("../../../remotion/public/showcase/", import.meta.url));
    for (const [id, s] of Object.entries(SHOWCASE_SHOTS)) expect(existsSync(root + s.file), id).toBe(true);
  });

  it("is part of a scene, and a montage or the Kagu mark is drawn in 2D", () => {
    const f = SceneFile.parse({
      version: 1,
      title: "t",
      cast: { kagu: { name: "Kagu", color: "#f2f2f2", style: "kagu" }, sam: { name: "Sam", color: "#336699" } },
      scenes: [
        { id: "S1", lineIds: ["L1.1"], bg: "office", grade: "day", chars: [{ id: "kagu", action: "talk", expr: "happy", pos: "left" }], camera: "static", transitionIn: "cut", caption: "word_pop" },
        { id: "S2", lineIds: ["L1.2"], bg: "office", grade: "day", chars: [], camera: "static", transitionIn: "cut", caption: "word_pop", showcase: { motion: "slam", shots: ["tp_app_book"], kicker: "Booked." } },
      ],
    });
    expect(lowPolyGaps(f.scenes[0]!)).toContain("character:kagu");
    expect(lowPolyGaps(f.scenes[1]!)).toContain("showcase");
  });
});

describe("self-branding narratives", () => {
  it("are grouped apart from the stories", () => {
    expect(isBrand("showcase")).toBe(true);
    expect(isBrand("mystery")).toBe(false);
    expect(Object.values(NARRATIVES).filter((n) => n.group === "brand").map((n) => n.label)).toEqual(["Project showcase", "Explainer", "Brand story"]);
  });

  it("carry a speaker per line into script.json; old narrations read as the narrator", () => {
    const n = NarrationFile.parse({
      version: 1,
      updatedAt: "2026-11-28T00:00:00.000Z",
      loops: [{ id: "L1", lines: [
        { id: "L1.1", text: "What are you looking for?", energy: 4, delivery: "cheeky", speaker: "kagu", beats: [], plants: [], payoffs: [] },
        { id: "L1.2", text: "A booking app for my club.", energy: 3, delivery: "plain", speaker: "client", beats: [], plants: [], payoffs: [] },
        { id: "L1.3", text: "An old line.", energy: 3, delivery: "", beats: [], plants: [], payoffs: [] },
      ] }],
    });
    expect(narrationToScript(n).lines.map((l) => l.speaker)).toEqual(["kagu", "client", undefined]);
  });
});
