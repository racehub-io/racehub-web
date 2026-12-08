import React from "react";
import { Link } from "react-router-dom";
import { browserOnly } from "../runtime";
import { Button } from "../components/ui";
import { closeHelp, helpButtonId, openHelp, useHelpState } from "./help";
import { AppRoute, routePath } from "./routes";
import styles from "./TopBar.module.scss";

type NavName = "live" | "sessions" | "analyse";

interface NavItem { name: NavName; label: string; path: string }

export function navItems(pagesBuild: boolean): NavItem[] {
  const items: NavItem[] = [
    { name: "live", label: "Live", path: routePath({ name: "live" }) },
    { name: "sessions", label: "Sessions", path: routePath({ name: "sessions" }) },
    { name: "analyse", label: "Analyse", path: routePath({ name: "analyse" }) },
  ];
  return pagesBuild ? items.filter(item => item.name !== "live") : items;
}

const items = navItems(browserOnly);

export interface TopBarProps {
  route: AppRoute | undefined;
  recording: boolean;
}

function toggleHelp(open: boolean) {
  if (open) closeHelp();
  else openHelp();
}

export function TopBar({ route, recording }: TopBarProps) {
  const { open } = useHelpState();
  return <header className={styles.bar}>
    <Link to={routePath({ name: "entry" })} className={styles.brand} aria-label="RaceHub home">
      <span className={styles.brandFull}>RaceHub</span>
      <span className={styles.brandShort} aria-hidden="true">RH</span>
    </Link>
    <nav className={styles.nav} aria-label="Main">
      <ul className={styles.list}>{items.map(item => <li key={item.name}>
        <Link to={item.path} className={styles.link} aria-current={route?.name === item.name ? "page" : undefined}>
          {item.label}
          {item.name === "live" && recording && <span className={styles.rec} aria-hidden="true">REC</span>}
        </Link>
      </li>)}</ul>
    </nav>
    <Button id={helpButtonId} variant="quiet" className={styles.help} aria-expanded={open} aria-haspopup="dialog"
      onClick={() => toggleHelp(open)}>
      <span className={styles.helpLabel}>Help</span>
      <span className={styles.helpGlyph} aria-hidden="true">?</span>
    </Button>
  </header>;
}
