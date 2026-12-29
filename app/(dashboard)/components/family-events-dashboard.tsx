"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchGrowthEventsYear, type GrowthEvent, type GrowthEventCategory } from "@/lib/growth-api";
import { vietnamToday } from "@/lib/vietnam-date";
import { YearlyEventsPanel } from "./yearly-events-panel";

export function FamilyEventsDashboard() {
  const currentYear = vietnamToday().slice(0, 4);
  const [year, setYear] = useState(currentYear);
  const [events, setEvents] = useState<GrowthEvent[]>([]);
  const [categories, setCategories] = useState<GrowthEventCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedYear, setLoadedYear] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const availableYears = useMemo(() => {
    const y = Number(currentYear);
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [currentYear]);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const next = await fetchGrowthEventsYear(year);
      if (version !== requestVersion.current) return;
      setEvents(next.events ?? []);
      setCategories(next.categories ?? []);
      setLoadedYear(year);
    } catch (error) {
      if (version === requestVersion.current) {
        setEvents((current) => current.filter((event) => event.date.startsWith(`${year}-`)));
        setLoadedYear(year);
        setLoadError(error instanceof Error ? error.message : "Không tải được sự kiện.");
      }
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, [year]);

  useEffect(() => {
    void load();
    return () => { requestVersion.current += 1; };
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-[1800px] px-3 py-4 sm:px-5">
      <YearlyEventsPanel
        availableYears={availableYears}
        categories={categories}
        events={loadedYear === year ? events : []}
        isLoading={isLoading || loadedYear !== year}
        loadError={loadedYear === year ? loadError : null}
        onChanged={() => void load()}
        onYearChange={setYear}
        year={year}
      />
    </div>
  );
}
