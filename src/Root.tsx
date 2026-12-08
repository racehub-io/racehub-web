import React, { lazy, ReactNode, useMemo } from "react";
import { BrowserRouter, HashRouter, Redirect, Route, Switch, useLocation } from "react-router-dom";
import { Home } from "./components/Home";
import { AppShell } from "./app/AppShell";
import { NotFound } from "./app/NotFound";
import { legacyRedirect, routePatterns } from "./app/routes";
import { RecorderProvider } from "./recorder/RecorderProvider";
import { useRecorderSummary } from "./recorder/useRecorder";
import { browserOnly } from "./runtime";
import { OpenSessionProvider } from "./workspace/OpenSessionProvider";

const Recorder = lazy(() => import("./components/Canvas/Recorder").then(({ Recorder }) => ({ default: Recorder })));
const Explorer = lazy(() => import("./components/Canvas/Explorer").then(({ Explorer }) => ({ default: Explorer })));
const Canvas = lazy(() => import("./components/Canvas").then(({ Canvas }) => ({ default: Canvas })));
const HelpPage = lazy(() => import("./components/Help/HelpPage").then(({ HelpPage }) => ({ default: HelpPage })));

function AppRoutes() {
  const { pathname, search } = useLocation();
  const target = legacyRedirect(pathname, search, browserOnly);
  if (target) return <Redirect to={target} />;
  return <Switch>
    <Route exact path={routePatterns.entry}><Home /></Route>
    {!browserOnly && <Route exact path={routePatterns.live}><Recorder /></Route>}
    <Route exact path={[...routePatterns.sessions]}><Explorer /></Route>
    <Route exact path={[...routePatterns.analyse]}><Canvas /></Route>
    <Route exact path={[...routePatterns.help]}><HelpPage /></Route>
    <Route><NotFound /></Route>
  </Switch>;
}

function RecordingShell({ children }: { children: ReactNode }) {
  const { recording } = useRecorderSummary();
  return useMemo(() => <AppShell recording={recording}>{children}</AppShell>, [recording, children]);
}

function Workspace({ children }: { children: ReactNode }) {
  if (browserOnly) return <OpenSessionProvider><AppShell>{children}</AppShell></OpenSessionProvider>;
  return <RecorderProvider>
    <OpenSessionProvider><RecordingShell>{children}</RecordingShell></OpenSessionProvider>
  </RecorderProvider>;
}

export default function Root() {
  const Router: React.ComponentType<{ children?: React.ReactNode }> = browserOnly ? HashRouter : BrowserRouter;
  return (
    <Router>
      <Workspace>
        <AppRoutes />
      </Workspace>
    </Router>
  );
}
