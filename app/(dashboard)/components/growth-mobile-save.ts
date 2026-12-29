"use client";

import { useEffect, useState } from "react";
import { vietnamNowDateTime } from "@/lib/vietnam-date";

type Job = { run: () => Promise<void>; due: number };
type SaveStatus = { pending: boolean; failed: boolean; savedAt: string | null };
const initialStatus: SaveStatus = { pending: false, failed: false, savedAt: null };

// Each field keeps its latest pending value. One writer at a time preserves the
// order of edits and additions, including when the selected day or tab changes.
function createQueue(publish: (status: SaveStatus) => void) {
  const jobs = new Map<string, Job>();
  const failed = new Map<string, Job>();
  let running = false;
  let active: { key: string; discarded: boolean } | undefined;
  let mounted = false;
  let savedAt: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function hasUnsaved() { return running || jobs.size > 0 || failed.size > 0; }
  function update() {
    if (mounted) publish({ pending: running || jobs.size > 0, failed: failed.size > 0, savedAt });
  }

  function schedule() {
    clearTimeout(timer);
    update();
    if (running || !jobs.size) return;
    const nextDue = Math.min(...Array.from(jobs.values(), (job) => job.due));
    timer = setTimeout(() => void drain(), Math.max(0, nextDue - Date.now()));
  }

  async function drain() {
    if (running) return;
    const ready = Array.from(jobs).find(([, job]) => job.due <= Date.now());
    if (!ready) return schedule();
    const [key, job] = ready;
    jobs.delete(key);
    running = true;
    active = { key, discarded: false };
    update();
    try {
      await job.run();
      savedAt = vietnamNowDateTime().slice(11);
    } catch {
      if (!active.discarded && !jobs.has(key)) failed.set(key, job);
    } finally {
      active = undefined;
      running = false;
      schedule();
    }
  }

  return {
    hasUnsaved,
    mount() { mounted = true; update(); },
    unmount() {
      mounted = false;
      for (const job of jobs.values()) job.due = 0;
      schedule();
    },
    save(key: string, run: Job["run"], delay = 0) {
      failed.delete(key);
      jobs.set(key, { run, due: Date.now() + delay });
      schedule();
    },
    discard(key: string) {
      if (active?.key === key) active.discarded = true;
      failed.delete(key);
      jobs.delete(key);
      schedule();
    },
    retry() {
      for (const [key, job] of failed) jobs.set(key, { ...job, due: 0 });
      failed.clear();
      schedule();
    },
  };
}

export function useGrowthMobileSave() {
  const [status, setStatus] = useState(initialStatus);
  const [queue] = useState(() => createQueue(setStatus));
  useEffect(() => {
    queue.mount();
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!queue.hasUnsaved()) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      queue.unmount();
    };
  }, [queue]);
  return { status, queue };
}
