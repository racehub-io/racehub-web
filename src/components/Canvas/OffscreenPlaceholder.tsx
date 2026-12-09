import React, { ReactNode, useRef } from "react";
import { useElementSize } from "../../analysis/useElementSize";
import { useInView } from "../../analysis/useInView";
import styles from "./LineChartPanel/LineChartPanel.module.scss";

export interface OffscreenPlaceholderProps {
  children: ReactNode;
  className?: string;
}

function useOffscreen() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const size = useElementSize(ref);
  const height = useRef(0);
  if (inView && size.height > 0) height.current = size.height;
  return { ref, inView, height: height.current };
}

export function OffscreenPlaceholder({ children, className }: OffscreenPlaceholderProps) {
  const { ref, inView, height } = useOffscreen();
  return <div ref={ref} className={[styles.offscreen, className].filter(Boolean).join(" ")}
    style={inView || !height ? undefined : { height }} data-offscreen={inView ? undefined : ""}>
    {inView ? children : null}
  </div>;
}
