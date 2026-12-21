/**
 * Locks across processes. A `pnpm story` command takes projects/.job.lock
 * before calling Claude, and the worker's queue waits while it is held. Each
 * app job takes its own project's lock (projects/.job-<project>.lock), so jobs
 * for different projects run side by side. A lock left by a process that no
 * longer exists is stale and taken over.
 */
import { projectsDir } from "@studio/project";
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const Holder = z.object({ pid: z.int(), label: z.string(), startedAt: z.string() });
export type Holder = z.infer<typeof Holder>;

export class BusyError extends Error {
  override name = "BusyError";
  constructor(readonly holder: Holder) {
    super(`another job is running: ${holder.label} (pid ${holder.pid}, since ${holder.startedAt}).`);
  }
}

const lockFile = (project?: string) => join(projectsDir(), project ? `.job-${project.replace(/[^A-Za-z0-9._-]/g, "_")}.lock` : ".job.lock");

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function currentHolder(project?: string): Holder | undefined {
  try {
    const h = Holder.parse(JSON.parse(readFileSync(lockFile(project), "utf8")));
    return alive(h.pid) ? h : undefined;
  } catch {
    return undefined;
  }
}

/** Takes the lock (the CLI's, or one project's) or throws BusyError. Returns the release function. */
export function acquire(label: string, project?: string): () => void {
  mkdirSync(projectsDir(), { recursive: true });
  const file = lockFile(project);
  for (let tries = 0; tries < 2; tries++) {
    try {
      const fd = openSync(file, "wx");
      writeSync(fd, JSON.stringify({ pid: process.pid, label, startedAt: new Date().toISOString() }));
      closeSync(fd);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        process.off("exit", release);
        rmSync(file, { force: true });
      };
      process.on("exit", release);
      return release;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const holder = currentHolder(project);
      if (holder) throw new BusyError(holder);
      rmSync(file, { force: true }); // stale: its process is gone
    }
  }
  throw new Error(`could not take ${file}`);
}

export async function withLock<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const release = acquire(label);
  try {
    return await fn();
  } finally {
    release();
  }
}
