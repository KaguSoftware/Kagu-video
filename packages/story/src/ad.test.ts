import { describe, expect, it } from "vitest";
import { checkAd } from "./ad";

const lines = (xs: [("kagu" | "client"), string][]) => xs.map(([speaker, text], i) => ({ id: `L1.${i + 1}`, speaker, text }));

describe("checkAd", () => {
  it("passes a script that hooks, names the brand early and ends on what to do next", () => {
    expect(checkAd(lines([["kagu", "Kagu here. What are you looking for?"], ["client", "Something simple for my padel club."], ["kagu", "Watch this."], ["kagu", "Players book a court in two taps."], ["kagu", "Tell us what you need, at kagu software dot com."]]))).toEqual([]);
  });

  it("flags the first padel ad: brand last, no ask, a montage of fragments", () => {
    const problems = checkAd(lines([["kagu", "What are you looking for?"], ["client", "Something simple. My phone rings all day with bookings."], ["kagu", "Simple? Watch this."], ["kagu", "Pick a time."], ["kagu", "One system."], ["client", "Thanks."], ["kagu", "Kagu. Software, done right. What's yours?"]]));
    expect(problems).toHaveLength(3);
    expect(problems.join(" ")).toMatch(/first 16 words.*dot com.*under 4 words/s);
  });
});
