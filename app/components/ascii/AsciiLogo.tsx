"use client";

/*
  The Kagu mark as a small solid-white ASCII sculpture, fitted to its box
  (Kagu Software site, src/components/ascii/AsciiLogo.tsx, on the canvas
  engine instead of WebGL). It turns slowly and looks toward the cursor.
  Animates only while visible, capped fps, a still frame under reduced
  motion. `shatter` freezes it part-way into dust (used when the helper is
  offline). The wrapper needs a size from outside. Decorative.
*/
import { useEffect, useMemo, useRef } from "react";
import { AsciiField } from "./AsciiField";
import { createLogoProgram } from "./logoProgram";
import "./ascii.css";

export function AsciiLogo({ shatter = 0, still = false, fps = 30, field = false, className = "" }: { shatter?: number; still?: boolean; fps?: number; field?: boolean; className?: string }) {
  const control = useRef<Record<string, number>>({ k: shatter });
  useEffect(() => {
    control.current.k = shatter;
  }, [shatter]);
  const program = useMemo(() => () => createLogoProgram({ field, place: "fit" }), [field]);
  // glyph size follows the box so small logos stay legible and big ones stay detailed
  const fontSize = (w: number, h: number) => Math.max(5, Math.min(10, Math.min(w / 130, h / 50)));
  return (
    <div className={`ascii-logo ${className}`.trim()} aria-hidden="true">
      <AsciiField program={program} control={control} interactive still={still} stillTime={8} fps={fps} fontSize={fontSize} maxCells={12000} fontWeight={400} lineHeight={1.15} />
    </div>
  );
}
