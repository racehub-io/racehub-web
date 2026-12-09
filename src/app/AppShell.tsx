import React, { Component, MouseEvent, ReactNode, RefObject, Suspense, useRef } from "react";
import { HelpDrawer } from "../components/Help/HelpDrawer";
import { Button, Notice } from "../components/ui";
import { browserOnly } from "../runtime";
import { Announcer } from "./announce";
import { RecorderStrip } from "./RecorderStrip";
import { RouteEffects } from "./RouteEffects";
import { ShortcutHandler } from "./ShortcutHandler";
import { useStickyStack } from "./stickyStack";
import { TopBar } from "./TopBar";
import { useAppRoute } from "./useAppRoute";
import type { AppRoute } from "./routes";
import styles from "./AppShell.module.scss";

export const mainContentId = "main-content";

export interface AppShellProps {
  children: ReactNode;
  recording?: boolean;
}

export function showsRecorderStrip(route: AppRoute | undefined): boolean {
  return route?.name !== "live";
}

function skipToMain(event: MouseEvent<HTMLAnchorElement>, mainRef: RefObject<HTMLElement | null>) {
  event.preventDefault();
  mainRef.current?.focus();
}

export function RouteLoading() {
  return <p className={styles.loading} role="status" data-route-loading>Loading...</p>;
}

export const routeFailedCopy = {
  title: "This view could not load",
  detail: "Reload the page to try again.",
  reload: "Reload page",
} as const;

function reloadPage() {
  window.location.reload();
}

export function RouteFailed() {
  return <div className={styles.failed}>
    <h1 data-route-heading tabIndex={-1}>{routeFailedCopy.title}</h1>
    <Notice tone="error" live="alert" actions={<Button variant="secondary" onClick={reloadPage}>{routeFailedCopy.reload}</Button>}>
      {routeFailedCopy.detail}
    </Notice>
  </div>;
}

interface RouteBoundaryState { failed: boolean }

class RouteBoundary extends Component<{ children: ReactNode }, RouteBoundaryState> {
  state: RouteBoundaryState = { failed: false };

  static getDerivedStateFromError(): RouteBoundaryState {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <RouteFailed /> : this.props.children;
  }
}

export function AppShell({ children, recording = false }: AppShellProps) {
  const route = useAppRoute();
  const stackRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  useStickyStack(stackRef, "shell");
  return <div className={styles.shell}>
    <a className={styles.skip} href={`#${mainContentId}`} onClick={event => skipToMain(event, mainRef)}>Skip to main content</a>
    <div ref={stackRef} className={styles.stack}>
      <TopBar route={route} recording={recording} />
      {!browserOnly && showsRecorderStrip(route) && <RecorderStrip />}
    </div>
    <main id={mainContentId} ref={mainRef} tabIndex={-1} className={styles.main}>
      <RouteBoundary key={route?.name ?? "not-found"}><Suspense fallback={<RouteLoading />}>{children}</Suspense></RouteBoundary>
    </main>
    <Announcer className={styles.announcer} />
    <RouteEffects route={route} recording={recording} mainRef={mainRef} />
    <ShortcutHandler />
    <HelpDrawer />
  </div>;
}
