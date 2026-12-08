import React from "react";
import { Link } from "react-router-dom";
import { browserOnly } from "../runtime";
import { routePath } from "./routes";
import styles from "./NotFound.module.scss";

export function NotFound() {
  return <div className={styles.notFound}>
    <h1 data-route-heading tabIndex={-1}>Page not found</h1>
    <p>This page does not exist.</p>
    <p className={styles.links}>
      <Link to={routePath({ name: "sessions" })}>Sessions</Link>
      {!browserOnly && <Link to={routePath({ name: "live" })}>Live</Link>}
    </p>
  </div>;
}
