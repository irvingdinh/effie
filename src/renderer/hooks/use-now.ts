import { useEffect, useState } from "react";

/**
 * Subscribes the calling component to a wall-clock tick every `intervalMs`,
 * returning the current `Date.now()` value. Use for relative-time labels
 * ("2m ago") that need to live-update without a parent re-render.
 */
export const useNow = (intervalMs: number): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const handle = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(handle);
  }, [intervalMs]);

  return now;
};
