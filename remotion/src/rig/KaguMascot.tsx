import type { ExpressionId } from "@studio/schema";
import { FPS, INK, PAPER, mix } from "../theme";

/*
 * Kagu, the talking mark (cast style "kagu", self-branding videos). The Kagu
 * bird from the Kagu Software site (Kagu-website src/components/KaguMark.tsx),
 * drawn the way this library draws everyone: ink lines, a paper fill, a soft
 * halo. It hovers above the ground, blinks, and its wing flaps with the
 * mouth curve of the action it plays, so it "talks" on exactly the frames a
 * stick figure's mouth would open.
 *
 * The mark's head (the fold) points left in its own drawing; facing right
 * mirrors it.
 */

const RIBBON = "M 1078 0 L 778 0 Q 741 0 719 19 L 459 262 L 340 146 L 104 146 L 218 256 L 345 368 L 564 369 L 663 463 L 911 486 L 733 317 Z";
const FOLD = "M 104 146 L 0 256 L 218 256 Z";
const WING = "M 1078 0 L 778 0 Q 741 0 719 19 L 345 368 L 677 368 Z";
const MW = 1079;
const MH = 486;
/** Where the wing hinges: the middle of its lower edge. */
const HINGE = { x: 511, y: 368 };
const EYE = { x: 236, y: 196 };

/** Width of the mark on stage at scale 1. The framing fits characters by height, so a mark much wider than a figure would spill out of a 9:16 frame. */
const WIDTH = 250;
/** How high the mark hovers above the ground line (about a figure's chest). */
const HOVER = 140;

/** Where the mark's eye and body are on stage (for the camera's face and character anchors), at rest. */
export function kaguAnchors(x: number, groundY: number, facing: 1 | -1, scale = 1): { head: { x: number; y: number }; body: { x: number; y: number } } {
  const k = (WIDTH * scale) / MW;
  const cx = x + facing * WIDTH * scale * 0.12;
  const top = groundY - HOVER * scale - MH * k;
  // the "face" a close-up aims at: the eye's height, but the mark's middle, so a tight zoom keeps the whole bird in frame
  return { head: { x: cx, y: top + EYE.y * k }, body: { x: cx, y: top + (MH * k) / 2 } };
}

type Props = {
  x: number;
  groundY: number;
  facing: 1 | -1;
  frame: number;
  /** 0..1, the action's mouth curve: how open the "mouth" is this frame */
  mouth: number;
  blink: number;
  expr: ExpressionId;
  phase: number;
  scale?: number;
  silhouette?: boolean;
};

export function KaguMascot({ x, groundY, facing, frame, mouth, blink, expr, phase, scale = 1, silhouette = false }: Props) {
  const t = frame / FPS;
  const k = (WIDTH * scale) / MW;
  // a slow hover with a little sway; talking adds a quick bounce on every syllable
  const bob = Math.sin(t * Math.PI * 2 * 0.55 + phase * 6) * 10 - mouth * 9;
  const sway = Math.sin(t * Math.PI * 2 * 0.31 + phase * 4) * 2.2;
  const flap = -mouth * 16 + Math.sin(t * Math.PI * 2 * 0.9 + phase) * 1.6;
  const squash = 1 - mouth * 0.035;
  const happy = expr === "happy" || expr === "laughing" || expr === "smirk" || expr === "in_love";
  const shocked = expr === "shock" || expr === "fear";

  const ink = INK;
  const paper = silhouette ? INK : PAPER;
  const mid = silhouette ? INK : mix(PAPER, "#9aa3ad", 0.42);
  const deep = silhouette ? INK : mix(PAPER, "#5b6470", 0.55);
  const line = 9 / k; // a constant on-screen stroke, whatever the scale

  const top = groundY - HOVER * scale - MH * k + bob;
  // the mark's head leads: shift its body a little toward where it faces, so the tail never hangs off the frame edge
  const cx = x + facing * WIDTH * scale * 0.12;
  const eyeR = shocked ? 24 : 18;

  return (
    <g>
      {/* the shadow on the ground shrinks as it bobs up */}
      <ellipse cx={cx} cy={groundY - 4} rx={WIDTH * scale * 0.32 * (1 - bob / 160)} ry={14 * scale} fill={INK} opacity={0.18} />
      <g transform={`translate(${cx} ${top}) rotate(${sway}) scale(${-facing * k} ${k * squash}) translate(${-MW / 2} 0)`}>
        {/* halo, like the figures': a paper outline that keeps it readable on any background */}
        {!silhouette && (
          <g stroke={PAPER} strokeWidth={line + 14 / k} strokeLinejoin="round" fill={PAPER} opacity={0.9}>
            <path d={RIBBON} />
            <path d={FOLD} />
          </g>
        )}
        <path d={RIBBON} fill={mid} stroke={ink} strokeWidth={line} strokeLinejoin="round" />
        <path d={FOLD} fill={deep} stroke={ink} strokeWidth={line} strokeLinejoin="round" />
        {/* the wing flaps on its hinge: this is the mouth */}
        <g transform={`rotate(${flap} ${HINGE.x} ${HINGE.y})`}>
          <path d={WING} fill={paper} stroke={ink} strokeWidth={line} strokeLinejoin="round" />
        </g>
        {/* the eye: blinks, widens in shock, smiles when happy */}
        {!silhouette &&
          (happy ? (
            <path d={`M ${EYE.x - 22} ${EYE.y + 6} Q ${EYE.x} ${EYE.y - 20} ${EYE.x + 22} ${EYE.y + 6}`} fill="none" stroke={ink} strokeWidth={line * 1.1} strokeLinecap="round" />
          ) : (
            <g>
              <ellipse cx={EYE.x} cy={EYE.y} rx={eyeR} ry={Math.max(2, eyeR * (1 - blink))} fill={ink} />
              {blink < 0.5 && <circle cx={EYE.x - eyeR * 0.35} cy={EYE.y - eyeR * 0.35} r={eyeR * 0.3} fill={PAPER} />}
            </g>
          ))}
      </g>
    </g>
  );
}
