import { useMemo } from "react";

export const plotBackgroundProperty = "--rh-inset";

export function usePlotBackground(): string {
  return useMemo(() => {
    try {
      return getComputedStyle(document.documentElement).getPropertyValue(plotBackgroundProperty).trim();
    } catch {
      return "";
    }
  }, []);
}
