import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { AppRoute, parseRoute } from "./routes";

export function useAppRoute(): AppRoute | undefined {
  const { pathname, search } = useLocation();
  return useMemo(() => parseRoute(pathname, search), [pathname, search]);
}
