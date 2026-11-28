import { z } from "zod";

/**
 * Showcase shots: real screens of Kagu's own work, for the self-branding
 * videos (NARRATIVES group "brand"). Like the catalogue, this is the only
 * list of ids a scene's `showcase` may use. The images live in
 * remotion/public/showcase/ (committed: they are public App Store and website
 * visuals), so every computer renders the same thing.
 *
 * Adding a project: drop its screens into remotion/public/showcase/<project>/
 * and list them here. Never add a screen that shows real customer data or
 * anything confidential (the Touch Padel operator app stays out for that
 * reason).
 */

export type ShotKind = "phone" | "web";
type Shot = { project: string; kind: ShotKind; file: string; description: string; /** a page taller than the frame, for the scroll motion */ long?: boolean };

export const SHOWCASE_PROJECTS = {
  touch_padel: {
    name: "Touch Padel",
    description: "A padel club with a cafe in Iraq. Kagu built the guest booking app (iPhone and Android, English and Arabic), the public website with QR cafe ordering, and the staff system.",
  },
} as const satisfies Record<string, { name: string; description: string }>;
export type ShowcaseProjectId = keyof typeof SHOWCASE_PROJECTS;

export const SHOWCASE_SHOTS = {
  tp_app_book: { project: "touch_padel", kind: "phone", file: "touch-padel/app-1-book.jpg", description: "Booking app home: 'Book a court' over a 3D padel court with rackets and a ball, a lime 'Check availability' button, tab bar below." },
  tp_app_pick_time: { project: "touch_padel", kind: "phone", file: "touch-padel/app-2-pick-a-time.jpg", description: "Pick a time: day strip, 60/120/180 min, Court 1 and Court 2 with time slots and prices over a tilted 3D court." },
  tp_app_availability: { project: "touch_padel", kind: "phone", file: "touch-padel/app-availability.jpg", description: "Availability grid: a week of days, then two columns of hourly slots with prices and 'courts free'." },
  tp_app_hold: { project: "touch_padel", kind: "phone", file: "touch-padel/app-hold.jpg", description: "Review and confirm: 'Slot held for you' with a countdown, the court, date, time and price, a big lime 'Reserve court' button." },
  tp_app_reservations: { project: "touch_padel", kind: "phone", file: "touch-padel/app-reservations.jpg", description: "My reservations: a lime 'Next up, Court 2' card, then confirmed bookings with dates and prices." },
  tp_app_join: { project: "touch_padel", kind: "phone", file: "touch-padel/app-3-join.jpg", description: "Join a match: open seats on a court diagram, 'Book and invite', upcoming Americano nights with places left." },
  tp_app_club_menu: { project: "touch_padel", kind: "phone", file: "touch-padel/app-4-club-menu.jpg", description: "Club cafe menu: coffee, smoothie, tea tabs, drinks with prices, 'sold out today' tags." },
  tp_app_coaches: { project: "touch_padel", kind: "phone", file: "touch-padel/app-5-coaches.jpg", description: "Coaches: a court with drills animating, 'My lessons' and 'Group sessions' cards, coach cards." },
  tp_web_hero: { project: "touch_padel", kind: "web", file: "touch-padel/web-hero.jpg", description: "Website hero: a player mid-serve in blue, 'It's all in one touch', 'Book on WhatsApp' and 'Call the desk'." },
  tp_web_court: { project: "touch_padel", kind: "web", file: "touch-padel/web-court.jpg", description: "Website: 'Every point, one touch', the court diagram with a 'Book a court' button over lime lines." },
  tp_web_coaches: { project: "touch_padel", kind: "web", file: "touch-padel/web-coaches.jpg", description: "Website: a player with a racket, 'Your first touch? Start here', lessons with the coaches." },
  tp_web_play: { project: "touch_padel", kind: "web", file: "touch-padel/web-play.jpg", description: "Website: giant 'Play smash win' in white and lime over black, two players shaking hands." },
  tp_web_page: { project: "touch_padel", kind: "web", file: "touch-padel/web-page.jpg", description: "The whole website home page top to bottom (for the scroll motion).", long: true },
} as const satisfies Record<string, Shot & { project: ShowcaseProjectId }>;
export type ShowcaseShotId = keyof typeof SHOWCASE_SHOTS;

export const ShowcaseShotId = z.enum(Object.keys(SHOWCASE_SHOTS) as [ShowcaseShotId, ...ShowcaseShotId[]], {
  error: (i) => `unknown showcase shot ${JSON.stringify(i.input)}. Known: ${Object.keys(SHOWCASE_SHOTS).join(", ")}`,
});

/**
 * How a showcase scene moves. Every motion cuts or moves on the beat; a
 * scene is one burst of the montage (0.5–3 s), so keep them short and chain
 * them.
 */
export const SHOWCASE_MOTIONS = {
  slam: { description: "The phone slams in from below with overshoot, then the screens hard-cut every few frames. The opener of a montage.", needs: "phone" },
  flick: { description: "Rapid-fire cuts: each shot fills the frame for a beat, with a white flash between. Pure speed; give it 3–6 shots.", needs: "any" },
  orbit: { description: "One phone floating in 3D, turning and tilting slowly while its screen changes. The 'look how pretty' beat.", needs: "phone" },
  fan: { description: "Three to five phones fan out side by side like a hand of cards, then the middle one zooms to fill the frame.", needs: "phone" },
  zoom_punch: { description: "Punches into one screen in two hard zoom steps with a shake. Lands a detail (a button, a price, a slot).", needs: "any" },
  scroll: { description: "A browser window scrolls fast down a long page, with motion blur. Needs a long web shot.", needs: "web" },
  browser: { description: "A browser window flies in with a 3D tilt and settles while its page swaps. The website beat.", needs: "web" },
  split: { description: "A phone and a browser side by side, both changing screens: 'app and site, one system'.", needs: "both" },
} as const satisfies Record<string, { description: string; needs: "phone" | "web" | "any" | "both" }>;
export type ShowcaseMotionId = keyof typeof SHOWCASE_MOTIONS;
export const ShowcaseMotion = z.enum(Object.keys(SHOWCASE_MOTIONS) as [ShowcaseMotionId, ...ShowcaseMotionId[]], {
  error: (i) => `unknown showcase motion ${JSON.stringify(i.input)}. Known: ${Object.keys(SHOWCASE_MOTIONS).join(", ")}`,
});

/** A scene's montage burst: real screens, one motion, an optional kicker word slammed on top. */
export const ShowcaseInScene = z
  .strictObject({
    motion: ShowcaseMotion,
    shots: z.array(ShowcaseShotId).min(1, "a showcase needs at least one shot").max(6, "at most 6 shots per showcase scene"),
    /** One to three words slammed over the montage ("Book.", "In seconds."). */
    kicker: z.string().trim().min(1).max(24).optional(),
  })
  .superRefine((s, ctx) => {
    const kinds = new Set(s.shots.map((id) => SHOWCASE_SHOTS[id].kind));
    const needs = SHOWCASE_MOTIONS[s.motion].needs;
    if (needs === "phone" && !kinds.has("phone")) ctx.addIssue({ code: "custom", path: ["shots"], message: `"${s.motion}" shows phones: give it at least one phone shot` });
    if (needs === "web" && !kinds.has("web")) ctx.addIssue({ code: "custom", path: ["shots"], message: `"${s.motion}" shows a browser: give it at least one web shot` });
    if (needs === "both" && !(kinds.has("phone") && kinds.has("web"))) ctx.addIssue({ code: "custom", path: ["shots"], message: `"split" shows a phone and a browser: give it one of each` });
    if (s.motion === "scroll" && !s.shots.some((id) => (SHOWCASE_SHOTS[id] as Shot).long)) ctx.addIssue({ code: "custom", path: ["shots"], message: `"scroll" needs a long page shot (${Object.entries(SHOWCASE_SHOTS).filter(([, v]) => (v as Shot).long).map(([k]) => k).join(", ")})` });
  });
export type ShowcaseInScene = z.infer<typeof ShowcaseInScene>;
