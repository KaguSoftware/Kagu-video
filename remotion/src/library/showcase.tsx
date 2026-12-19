import { SHOWCASE_PROJECTS, SHOWCASE_SHOTS, isScreenKind, type ShowcaseInScene, type ShowcaseShotId } from "@studio/schema";
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { isPortrait, useView, type View } from "../scene/view";
import { hash01 } from "../theme";

/*
 * Showcase bursts (self-branding videos, packages/schema/src/showcase.ts):
 * real screens of Kagu's work in a phone or a window (a browser, or a desktop
 * app such as the Touch Padel operator), cut and moved on the
 * beat. A burst replaces the stage for its scene. Everything is driven by the
 * frame, so a render and the editor's live player draw the same thing.
 *
 * The look follows the Kagu Software site: near-black, white type, the work
 * carrying the colour (a glow sampled from the project's own palette).
 */

/** Where showcase images are served from: the Remotion bundle (renders) or the worker (the editor's live player). */
export const ShowcaseBaseContext = createContext<string | undefined>(undefined);
function useShotUrl(): (id: ShowcaseShotId) => string {
  const base = useContext(ShowcaseBaseContext);
  return (id) => {
    const file = SHOWCASE_SHOTS[id].file;
    return base ? `${base.replace(/\/$/, "")}/${file}` : staticFile(`showcase/${file}`);
  };
}

/** What a window's address bar reads: the site's address, or the desktop app's name. */
const SITE: Record<string, string> = { touch_padel: "touch-padel.com" };
function windowLabel(id: ShowcaseShotId): string {
  const s = SHOWCASE_SHOTS[id];
  if (s.kind === "desktop") return `${SHOWCASE_PROJECTS[s.project].name} Operator`;
  return SITE[s.project] ?? "";
}

const GLOW: Record<string, string> = { touch_padel: "#2f57d6" };
const ACCENT: Record<string, string> = { touch_padel: "#a8d36b" };
const BG = "#0a0a0a";
/** 9:16: the device fills the space between the top of the safe box and the captions (docs/ADS.md: tight on the product). */
const PORTRAIT_CY = 0.43;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Which shot is on screen at `frame` when `n` shots share `frames` evenly. */
const slot = (frame: number, frames: number, n: number) => Math.min(n - 1, Math.floor((frame / Math.max(1, frames)) * n));

// ---------------------------------------------------------------- frames

function Phone({ src, height, style }: { src: string; height: number; style?: CSSProperties }) {
  const width = height * 0.462;
  const r = width * 0.16;
  const bezel = width * 0.035;
  return (
    <div style={{ position: "absolute", width, height, borderRadius: r, background: "#050505", padding: bezel, boxShadow: `0 ${height * 0.05}px ${height * 0.12}px rgba(0,0,0,0.65), inset 0 0 0 2px #2a2a2a`, ...style }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: r - bezel, overflow: "hidden", background: "#111" }}>
        <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
        {/* a soft sheen across the glass */}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(115deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 32%, rgba(255,255,255,0) 70%, rgba(255,255,255,0.05) 100%)" }} />
      </div>
    </div>
  );
}

function Browser({ src, width, height, offset = 0, blur = 0, style, url = "touch-padel.com" }: { src: string; width: number; height: number; offset?: number; blur?: number; style?: CSSProperties; url?: string }) {
  const bar = Math.max(30, height * 0.065);
  return (
    <div style={{ position: "absolute", width, height, borderRadius: 18, overflow: "hidden", background: "#151515", boxShadow: `0 ${height * 0.06}px ${height * 0.14}px rgba(0,0,0,0.7), inset 0 0 0 1px #2c2c2c`, ...style }}>
      <div style={{ height: bar, display: "flex", alignItems: "center", gap: bar * 0.22, padding: `0 ${bar * 0.45}px`, background: "#1b1b1b", borderBottom: "1px solid #2a2a2a" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} style={{ width: bar * 0.3, height: bar * 0.3, borderRadius: "50%", background: c }} />
        ))}
        <span style={{ marginLeft: bar * 0.4, flex: 1, maxWidth: width * 0.4, height: bar * 0.55, borderRadius: bar, background: "#262626", color: "#9a9a9a", fontFamily: "Fredoka, sans-serif", fontSize: bar * 0.34, display: "flex", alignItems: "center", paddingLeft: bar * 0.4 }}>{url}</span>
      </div>
      <div style={{ position: "relative", height: height - bar, overflow: "hidden" }}>
        <Img src={src} style={{ position: "absolute", left: 0, top: -offset, width: "100%" }} />
        {/* motion blur while it scrolls fast: a faint ghost of the page trailing behind */}
        {blur > 0.3 && <Img src={src} style={{ position: "absolute", left: 0, top: -offset + Math.min(60, blur * 0.15), width: "100%", opacity: Math.min(0.45, blur / 400) }} />}
      </div>
    </div>
  );
}

/** A shot in its natural frame, centred: a phone for app screens, a browser for web pages. */
function Device({ id, view, size = 1, style }: { id: ShowcaseShotId; view: View; size?: number; style?: CSSProperties }) {
  const url = useShotUrl()(id);
  const portrait = isPortrait(view);
  if (SHOWCASE_SHOTS[id].kind === "phone") {
    const h = (portrait ? Math.min(0.57, 0.55 * size) * view.height : view.height * 0.8 * size);
    const cy = portrait ? view.height * PORTRAIT_CY : view.height / 2;
    return <Phone src={url} height={h} style={{ left: view.width / 2 - (h * 0.462) / 2, top: cy - h / 2, ...style }} />;
  }
  const w = portrait ? view.width * 0.95 : view.width * 0.72 * size;
  const h = w * 0.62;
  const cy = portrait ? view.height * PORTRAIT_CY : view.height / 2;
  return <Browser src={url} url={windowLabel(id)} width={w} height={h} style={{ left: view.width / 2 - w / 2, top: cy - h / 2, ...style }} />;
}

// ---------------------------------------------------------------- the stage behind every burst

function Backdrop({ project, frame }: { project: string; frame: number }) {
  const view = useView();
  const glow = GLOW[project] ?? "#333333";
  const accent = ACCENT[project] ?? "#f2f2f2";
  const drift = frame * 1.6;
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: "-20%", background: `radial-gradient(ellipse at 50% 55%, ${glow} 0%, ${glow}99 30%, ${glow}33 62%, transparent 85%)` }} />
      {/* fast diagonal speed lines in the project's accent, like the court lines of the work itself */}
      <svg width={view.width} height={view.height} style={{ position: "absolute", inset: 0, opacity: 0.4 }}>
        {Array.from({ length: 7 }, (_, i) => {
          const x = ((i * 397 + drift * (1 + (i % 3) * 0.6)) % (view.width + 800)) - 400;
          return <line key={i} x1={x} y1={-50} x2={x - view.height * 0.7} y2={view.height + 50} stroke={accent} strokeWidth={i % 2 ? 3 : 7} />;
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, transparent 60%, rgba(0,0,0,0.45) 100%)" }} />
    </AbsoluteFill>
  );
}

function Kicker({ text, frame, view }: { text: string; frame: number; view: View }) {
  const t = easeOutBack(clamp01(frame / 7));
  const portrait = isPortrait(view);
  const size = portrait ? 120 : 132;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: portrait ? 225 : view.height * 0.07,
        zIndex: 20,
        textAlign: "center",
        fontFamily: "Fredoka, sans-serif",
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1,
        color: "#ffffff",
        textTransform: "uppercase",
        letterSpacing: "-0.01em",
        transform: `scale(${0.4 + 0.6 * t}) rotate(${(1 - t) * -6}deg)`,
        opacity: clamp01(frame / 3),
        textShadow: "0 8px 0 rgba(0,0,0,0.55), 0 0 40px rgba(0,0,0,0.6)",
        WebkitTextStroke: "3px #0a0a0a",
      }}
    >
      {text}
    </div>
  );
}

/** A white flash for `len` frames after `at`. */
const flash = (frame: number, at: number, len = 3) => (frame >= at && frame < at + len ? 1 - (frame - at) / len : 0);

// ---------------------------------------------------------------- motions

type MotionProps = { shots: ShowcaseShotId[]; frame: number; frames: number; view: View };

function Slam({ shots, frame, frames, view }: MotionProps) {
  const phone = shots.filter((s) => SHOWCASE_SHOTS[s].kind === "phone");
  const list = phone.length ? phone : shots;
  const enter = easeOutBack(clamp01(frame / 10));
  const i = slot(Math.max(0, frame - 8), Math.max(1, frames - 8), list.length);
  const cutAt = 8 + Math.floor((i / list.length) * Math.max(1, frames - 8));
  const pulse = 1 + 0.05 * Math.max(0, 1 - (frame - cutAt) / 4);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${(1 - enter) * view.height * 0.9}px) rotate(${(1 - enter) * 9}deg) scale(${pulse})` }}>
        <Device id={list[i]!} view={view} />
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: i > 0 ? flash(frame, cutAt, 2) * 0.45 : 0 }} />
    </>
  );
}

function Flick({ shots, frame, frames, view }: MotionProps) {
  const i = slot(frame, frames, shots.length);
  const each = frames / shots.length;
  const local = frame - i * each;
  const id = shots[i]!;
  const zoom = 1.06 + 0.06 * (local / Math.max(1, each));
  const fromLeft = hash01(`${id}-${i}`) > 0.5 ? 1 : -1;
  const slide = (1 - easeOutExpo(clamp01(local / 5))) * 140 * fromLeft;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${slide}px) scale(${zoom})` }}>
        <Device id={id} view={view} size={SHOWCASE_SHOTS[id].kind === "phone" ? 1.12 : 1.15} />
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: i > 0 ? flash(frame, Math.round(i * each), 2) * 0.55 : 0 }} />
    </>
  );
}

function Orbit({ shots, frame, frames, view }: MotionProps) {
  const phone = shots.filter((s) => SHOWCASE_SHOTS[s].kind === "phone");
  const list = phone.length ? phone : shots;
  const p = frame / Math.max(1, frames);
  const enter = easeOutExpo(clamp01(frame / 14));
  const rotY = interpolate(p, [0, 1], [-28, 24]);
  const rotX = 10 + Math.sin(p * Math.PI * 2) * 4;
  const i = slot(frame, frames, list.length);
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 1800 }}>
      <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `translateY(${(1 - enter) * 120 + Math.sin(frame / 9) * 10}px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${0.85 + 0.15 * enter})` }}>
        <Device id={list[i]!} view={view} size={1.05} />
      </div>
    </div>
  );
}

function Fan({ shots, frame, frames, view }: MotionProps) {
  const phone = shots.filter((s) => SHOWCASE_SHOTS[s].kind === "phone");
  const list = (phone.length ? phone : shots).slice(0, 5);
  const n = list.length;
  const portrait = isPortrait(view);
  const spread = portrait ? view.width * 0.2 : view.width * 0.14;
  const zoomStart = frames * 0.62;
  const zoom = easeInOut(clamp01((frame - zoomStart) / Math.max(1, frames - zoomStart)));
  const mid = Math.floor(n / 2);
  return (
    <>
      {list.map((id, i) => {
        const k = i - (n - 1) / 2;
        const enter = easeOutBack(clamp01((frame - i * 2) / 10));
        const isMid = i === mid;
        const away = isMid ? 0 : zoom;
        const scale = isMid ? 0.72 + zoom * 0.5 : 0.72 - away * 0.2;
        return (
          <div
            key={id + i}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: isMid ? 10 : 5 - Math.abs(k),
              opacity: isMid ? 1 : 1 - away,
              transform: `translateX(${k * spread * enter * (1 + away)}px) translateY(${(1 - enter) * view.height + Math.abs(k) * 30}px) rotate(${k * 8 * enter * (1 - (isMid ? zoom : 0))}deg) scale(${scale})`,
            }}
          >
            <Device id={id} view={view} />
          </div>
        );
      })}
    </>
  );
}

function ZoomPunch({ shots, frame, frames, view }: MotionProps) {
  const id = shots[0]!;
  const steps = [0, frames * 0.34, frames * 0.68];
  const level = steps.filter((s) => frame >= s).length - 1;
  const since = frame - steps[level]!;
  const target = [1, 1.55, 2.25][level]!;
  const prev = [1, 1, 1.55][level]!;
  const z = prev + (target - prev) * easeOutExpo(clamp01(since / 5));
  const shake = level > 0 ? Math.max(0, 1 - since / 8) * 18 : 0;
  const sx = (hash01(`${frame}x`) - 0.5) * shake;
  const sy = (hash01(`${frame}y`) - 0.5) * shake;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, transformOrigin: "50% 46%", transform: `translate(${sx}px, ${sy}px) scale(${z})` }}>
        <Device id={id} view={view} />
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: level > 0 ? flash(frame, Math.round(steps[level]!), 2) * 0.5 : 0 }} />
    </>
  );
}

function Scroll({ shots, frame, frames, view }: MotionProps) {
  const id = (shots.find((s) => "long" in SHOWCASE_SHOTS[s]) ?? shots[0])!;
  const url = useShotUrl()(id);
  const portrait = isPortrait(view);
  const w = portrait ? view.width * 0.9 : view.width * 0.62;
  const h = portrait ? view.height * 0.52 : view.height * 0.84;
  const pageH = w * 2.81; // the long page's aspect (1000 × 2806)
  const travel = Math.max(0, pageH - h * 0.9);
  const p = easeInOut(clamp01((frame - 4) / Math.max(1, frames - 8)));
  const v = Math.abs(easeInOut(clamp01((frame - 3) / Math.max(1, frames - 8))) - p) * 400;
  const enter = easeOutExpo(clamp01(frame / 10));
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 2000 }}>
      <div style={{ position: "absolute", inset: 0, transform: `rotateX(${(1 - enter) * 25}deg) scale(${0.9 + 0.1 * enter})` }}>
        <Browser src={url} url={windowLabel(id)} width={w} height={h} offset={travel * p} blur={v} style={{ left: view.width / 2 - w / 2, top: (portrait ? view.height * 0.47 : view.height / 2) - h / 2 }} />
      </div>
    </div>
  );
}

function BrowserFly({ shots, frame, frames, view }: MotionProps) {
  const web = shots.filter((s) => isScreenKind(SHOWCASE_SHOTS[s].kind));
  const list = web.length ? web : shots;
  const enter = easeOutExpo(clamp01(frame / 14));
  const i = slot(frame, frames, list.length);
  const drift = (frame / Math.max(1, frames)) * 6;
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 1600 }}>
      <div style={{ position: "absolute", inset: 0, transform: `translateZ(${(1 - enter) * -600}px) rotateX(${(1 - enter) * 32 + 4}deg) rotateY(${(1 - enter) * -24 - 6 + drift}deg)` }}>
        <Device id={list[i]!} view={view} />
      </div>
    </div>
  );
}

function Split({ shots, frame, frames, view }: MotionProps) {
  const url = useShotUrl();
  const phones = shots.filter((s) => SHOWCASE_SHOTS[s].kind === "phone");
  const webs = shots.filter((s) => isScreenKind(SHOWCASE_SHOTS[s].kind) && !("long" in SHOWCASE_SHOTS[s]));
  const webList = webs.length ? webs : shots.filter((s) => isScreenKind(SHOWCASE_SHOTS[s].kind));
  const portrait = isPortrait(view);
  const enter = easeOutBack(clamp01(frame / 12));
  const pi = slot(frame, frames, Math.max(1, phones.length));
  const wi = slot(frame, frames, Math.max(1, webList.length));
  const bw = portrait ? view.width * 0.86 : view.width * 0.56;
  const bh = bw * 0.62;
  const ph = portrait ? view.height * 0.42 : view.height * 0.78;
  const bLeft = portrait ? view.width / 2 - bw / 2 : view.width * 0.08;
  const bTop = portrait ? view.height * 0.22 : view.height / 2 - bh / 2;
  const pLeft = portrait ? view.width * 0.5 - (ph * 0.462) / 2 + view.width * 0.18 : view.width * 0.66;
  const pTop = portrait ? view.height * 0.33 : view.height / 2 - ph / 2;
  return (
    <>
      {webList[wi] && <Browser src={url(webList[wi]!)} url={windowLabel(webList[wi]!)} width={bw} height={bh} style={{ left: bLeft, top: bTop, transform: `translateX(${(1 - enter) * -view.width * 0.6}px) rotateY(8deg)` }} />}
      {phones[pi] && <Phone src={url(phones[pi]!)} height={ph} style={{ left: pLeft, top: pTop, transform: `translateX(${(1 - enter) * view.width * 0.6}px) rotate(${(1 - enter) * 10 + 4}deg)` }} />}
    </>
  );
}

const MOTIONS: Record<ShowcaseInScene["motion"], (p: MotionProps) => ReactNode> = {
  slam: Slam,
  flick: Flick,
  orbit: Orbit,
  fan: Fan,
  zoom_punch: ZoomPunch,
  scroll: Scroll,
  browser: BrowserFly,
  split: Split,
};

/** One montage burst: the backdrop, the screens in motion, the kicker. Fills its scene. */
export function ShowcaseView({ showcase, frames }: { showcase: ShowcaseInScene; frames: number }) {
  const frame = useCurrentFrame();
  const view = useView();
  const project = SHOWCASE_SHOTS[showcase.shots[0]!].project;
  const Motion = MOTIONS[showcase.motion];
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: BG }}>
      <Backdrop project={project} frame={frame} />
      <AbsoluteFill>
        <Motion shots={[...showcase.shots]} frame={frame} frames={frames} view={view} />
      </AbsoluteFill>
      {showcase.kicker && <Kicker text={showcase.kicker} frame={frame} view={view} />}
    </AbsoluteFill>
  );
}
