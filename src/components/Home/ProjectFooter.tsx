import React from "react";
import { Link } from "react-router-dom";
import { cx } from "../ui/helpers";
import { entryCopy, footerLinks } from "./entryModel";
import styles from "./ProjectFooter.module.scss";

export function ProjectFooter({ className }: { className?: string }) {
  return <footer className={cx(styles.footer, className)}>
    <p className={styles.scope}>{entryCopy.footerScope}</p>
    <nav aria-label={entryCopy.footerLabel}>
      <ul className={styles.links}>
        {footerLinks.map(link => <li key={link.label}>
          {link.internal
            ? <Link className={styles.link} to={link.href}>{link.label}</Link>
            : <a className={styles.link} href={link.href}>{link.label}</a>}
        </li>)}
      </ul>
    </nav>
  </footer>;
}
