import React, { ReactNode } from "react";
import styles from "./VisuallyHidden.module.scss";

export interface VisuallyHiddenProps {
  children: ReactNode;
  as?: "span" | "div";
  id?: string;
}

export function VisuallyHidden({ children, as: Element = "span", id }: VisuallyHiddenProps) {
  return <Element id={id} className={styles.hidden}>{children}</Element>;
}
