import { useCallback, useState } from "react";

/** Where the ids of the trivia heard so far are kept, in the order first heard. */
const STORAGE_KEY = "kasu-zatsugaku:heard";

function load(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is number => Number.isInteger(id)) : [];
  } catch {
    // Storage blocked (private mode, settings) or a broken value: start empty.
    return [];
  }
}

function save(ids: readonly number[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked or full: the collection lasts only for this visit.
  }
}

/** The trivia this browser has heard, kept across visits. */
export function useCollection() {
  const [heard, setHeard] = useState<ReadonlySet<number>>(() => new Set(load()));

  const add = useCallback((id: number) => {
    setHeard((previous) => {
      if (previous.has(id)) return previous;
      const next = new Set(previous).add(id);
      save([...next]);
      return next;
    });
  }, []);

  return { heard, add };
}
