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
 * anything confidential. The Touch Padel operator screens (`tp_op_*`) are the
 * real staff app running against a local test database filled with FAKE
 * guests, staff and numbers, never the club's own data.
 */

/** phone: the guest app; web: the public site in a browser; desktop: a staff app in its own window. */
export type ShotKind = "phone" | "web" | "desktop";
type Shot = { project: string; kind: ShotKind; file: string; description: string; /** a page taller than the frame, for the scroll motion */ long?: boolean };
/** Shots drawn in a window (a browser or a desktop app), not a phone. */
export const isScreenKind = (kind: ShotKind) => kind !== "phone";

export const SHOWCASE_PROJECTS = {
  touch_padel: {
    name: "Touch Padel",
    description: "A padel club with a cafe in Iraq. Kagu built the guest booking app (iPhone and Android, English and Arabic), the public website with QR cafe ordering, and the operator: the staff system on the club's Windows computers (cafe till, court desk, floor plan, stock, staff, reports and analytics).",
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
  // The operator, the staff system (fake test data, see above). Blue rail on the left, light pages.
  tp_op_overview: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-overview.jpg", description: "Operator overview: 'Needs you' (a table calling a waiter), then a live 3D model of the whole club, courts in play and tables occupied." },
  tp_op_floor: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-floor.jpg", description: "Cafe floor plan in 3D: kitchen, bar, tables lit green with open tabs and minutes, one 'Paying', a red bell on a table, 'Wants the bill' in the side panel." },
  tp_op_till: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-till.jpg", description: "The cafe till: menu categories and item buttons, Table T1's lines and total, Bill, Split bill, Discount, big Cash and Card buttons." },
  tp_op_open_tabs: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-open-tabs.jpg", description: "Open tabs: a waiter call 'Table T4, wants the bill', then every open table with how long it has been open and its total." },
  tp_op_today: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-today.jpg", description: "Court desk, Today: 4 courts all 'On court' with minutes left, who is playing and who is next, arrivals, 'Every finished game is paid'." },
  tp_op_calendar: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-calendar.jpg", description: "Desk calendar: Court 1 to 4 side by side, the evening's bookings as blocks (green 'Arrived', blue 'Confirmed'), a red now line." },
  tp_op_money_in: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-money-in.jpg", description: "Money in report: the month's revenue split into padel and cafe, cash and card, discounts, voids and refunds, then a table day by day." },
  tp_op_court_sales: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-court-sales.jpg", description: "Court sales: bookings kept, hours booked, occupancy, court revenue, cancellations, no-shows, then each court's bookings and earnings." },
  tp_op_cafe_sales: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-cafe-sales.jpg", description: "Cafe sales: cafe revenue, orders, average order, items sold, then the best sellers (pizza, burger, pasta) by revenue." },
  tp_op_analytics: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-analytics.jpg", description: "Analytics summary: bookings with a trend line, occupancy ring, padel revenue, cancellations, and a donut of where the money came from." },
  tp_op_busy_times: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-busy-times.jpg", description: "Busy times: a heatmap of court occupancy by weekday and hour in shades of blue, and the fullest hour written underneath." },
  tp_op_stock: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-stock.jpg", description: "Stock, what we have: stock value, 'Needs attention' (below par, expiring soon), every ingredient with on hand, par and status." },
  tp_op_staff: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-staff.jpg", description: "Staff: everyone who can sign in, their role (owner, manager, cashier, court desk, kitchen), what each can open, PIN and access." },
  tp_op_court_rates: { project: "touch_padel", kind: "desktop", file: "touch-padel/op-court-rates.jpg", description: "Court settings: the four courts (indoor, outdoor) open for booking, and the rate card: peak and late prices for 60, 90 and 120 minutes." },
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
  browser: { description: "A window (the website, or the operator on a desktop shot) flies in with a 3D tilt and settles while its page swaps. The website or staff-system beat.", needs: "web" },
  split: { description: "A phone and a window side by side, both changing screens: 'app and site (or staff system), one system'.", needs: "both" },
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
    const kinds: ShotKind[] = s.shots.map((id) => SHOWCASE_SHOTS[id].kind);
    const phone = kinds.includes("phone");
    const screen = kinds.some(isScreenKind);
    const needs = SHOWCASE_MOTIONS[s.motion].needs;
    if (needs === "phone" && !phone) ctx.addIssue({ code: "custom", path: ["shots"], message: `"${s.motion}" shows phones: give it at least one phone shot` });
    if (needs === "web" && !screen) ctx.addIssue({ code: "custom", path: ["shots"], message: `"${s.motion}" shows a window: give it at least one web or desktop shot` });
    if (needs === "both" && !(phone && screen)) ctx.addIssue({ code: "custom", path: ["shots"], message: `"split" shows a phone and a window: give it one of each` });
    if (s.motion === "scroll" && !s.shots.some((id) => (SHOWCASE_SHOTS[id] as Shot).long)) ctx.addIssue({ code: "custom", path: ["shots"], message: `"scroll" needs a long page shot (${Object.entries(SHOWCASE_SHOTS).filter(([, v]) => (v as Shot).long).map(([k]) => k).join(", ")})` });
  });
export type ShowcaseInScene = z.infer<typeof ShowcaseInScene>;
