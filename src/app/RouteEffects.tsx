import { RefObject, useEffect, useRef } from "react";
import { useHistory } from "react-router-dom";
import { useStore } from "../modules/context";
import type { Session } from "../types";
import { AppRoute, documentTitle, notFoundTitle, routeFocusKey } from "./routes";

const routeHeadingSelector = "h1[data-route-heading]";
const routeLoadingSelector = "[data-route-loading]";
const focusWaitMs = 5000;

export function titleTrackName(route: AppRoute | undefined, session: Session | undefined): string | undefined {
  if (route?.name !== "analyse" || !session) return undefined;
  if (route.sessionId && session.uniqueSessionId !== route.sessionId) return undefined;
  return session.trackName || undefined;
}

function focusRouteTarget(main: HTMLElement, expired: boolean): boolean {
  const heading = main.querySelector<HTMLElement>(routeHeadingSelector);
  if (heading) {
    heading.focus();
    if (document.activeElement === heading) return true;
  }
  if (!expired && (heading || main.querySelector(routeLoadingSelector))) return false;
  main.focus();
  return true;
}

function useDocumentTitle(route: AppRoute | undefined, recording: boolean, trackName: string | undefined) {
  useEffect(() => {
    const context = { recording, trackName };
    document.title = route ? documentTitle(route, context) : notFoundTitle(context);
  }, [route, recording, trackName]);
}

function useRouteFocus(focusKey: string, mainRef: RefObject<HTMLElement | null>) {
  const history = useHistory();
  const initial = useRef(true);
  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      return undefined;
    }
    const main = mainRef.current;
    if (!main || history.action === "REPLACE") return undefined;
    if (history.action === "PUSH") window.scrollTo(0, 0);
    const start = document.activeElement;
    const deadline = performance.now() + focusWaitMs;
    let frame = 0;
    const tick = () => {
      const active = document.activeElement;
      if (active && active !== start && active !== document.body) return;
      if (!focusRouteTarget(main, performance.now() > deadline)) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [focusKey, mainRef, history]);
}

export interface RouteEffectsProps {
  route: AppRoute | undefined;
  recording: boolean;
  mainRef: RefObject<HTMLElement | null>;
}

export function RouteEffects({ route, recording, mainRef }: RouteEffectsProps) {
  const { store } = useStore();
  useDocumentTitle(route, recording, titleTrackName(route, store.selectedSession));
  useRouteFocus(routeFocusKey(route), mainRef);
  return null;
}
