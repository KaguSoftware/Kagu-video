"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { WORKER_URL } from "@/lib/worker-url";
import { wrap } from "@/lib/wide";
import { KaguMark } from "./brand";

type Helper = "checking" | "idle" | "busy" | "offline";

/** Asks the helper on this computer whether it is there and whether it is working, every few seconds. */
function useHelper(): Helper {
  const [state, setState] = useState<Helper>("checking");
  useEffect(() => {
    let alive = true;
    const ping = async () => {
      try {
        const r = await fetch(`${WORKER_URL}/health`, { cache: "no-store" });
        const j = (await r.json()) as { ok?: boolean; busy?: boolean };
        if (alive) setState(j.ok ? (j.busy ? "busy" : "idle") : "offline");
      } catch {
        if (alive) setState("offline");
      }
    };
    void ping();
    const t = setInterval(ping, 8000);
    window.addEventListener("focus", ping);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("focus", ping);
    };
  }, []);
  return state;
}

const HELPER: Record<Helper, { word: string; dot: string }> = {
  checking: { word: "Looking for the helper", dot: "bg-faint" },
  idle: { word: "Helper ready", dot: "bg-ok" },
  busy: { word: "Helper working", dot: "bg-text" },
  offline: { word: "Helper offline", dot: "bg-danger" },
};

/**
 * The header, as on kagusoftware.com: a slim floating glass bar with the
 * outlined bird and the serif "kagu", the places to go, and a white pill for
 * the main action. Beside it, the one fact that decides whether anything
 * works: is the helper on this computer answering.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const helper = useHelper();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const h = HELPER[helper];
  return (
    <header className="pointer-events-none sticky top-0 z-30 h-[68px]">
      <div className={`mx-auto ${wrap(pathname)} px-4 sm:px-6`}>
        <div className={`glass glass-blur pointer-events-auto mt-2.5 flex h-[50px] items-center gap-6 rounded-full pl-5 pr-2 transition-[border-color] duration-300 ${scrolled ? "!border-white/15" : ""}`}>
          <Link href="/" className="flex items-center gap-2.5 text-text" aria-label="Kagu Video, all stories">
            <KaguMark height={15} />
            <span className="relative -top-[0.12em] font-serif text-[1.4rem] leading-none tracking-[-0.02em]">
              kagu <span className="text-muted">video</span>
            </span>
          </Link>
          <nav aria-label="Main" className="ml-auto flex items-center gap-7 text-[0.906rem]">
            <span className="hidden items-center gap-2 font-mono text-[0.6875rem] tracking-[0.04em] text-faint md:flex" role="status" aria-live="polite">
              <span aria-hidden className={`relative inline-flex size-1.5 rounded-full ${h.dot}`}>
                {helper === "busy" && <span className="absolute inset-0 rounded-full bg-text motion-safe:animate-ping [animation-duration:1.8s]" />}
              </span>
              {h.word}
            </span>
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={`link-nav hidden sm:inline ${pathname === "/" ? "text-text" : "text-muted hover:text-text"}`}>
              Stories
            </Link>
            <Link href="/new" aria-current={pathname === "/new" ? "page" : undefined} className="inline-flex h-9 items-center rounded-full bg-text px-[1.125rem] text-sm font-medium text-room transition-[transform,box-shadow] duration-200 ease-soft hover:-translate-y-px hover:shadow-[0_0_0_4px_oklch(1_0_0/0.08)]">
              New story
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
