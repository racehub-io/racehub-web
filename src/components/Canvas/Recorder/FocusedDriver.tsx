import React, { useId } from "react";
import { Disclosure, VisuallyHidden } from "../../ui";
import { focusedStateLine, monitorCopy, valueDetail } from "./monitorView";
import type { FocusedDriverView, SpeedTraceView } from "./monitorView";
import { SpeedTrace } from "./SpeedTrace";
import { liveViewCopy } from "./useLiveView";
import { ValueCell } from "./ValueCell";
import styles from "./FocusedDriver.module.scss";

function FocusedDetails({ view }: { view: FocusedDriverView }) {
  return <Disclosure summary={liveViewCopy.details} className={styles.details}>
    <dl className={styles.detailList}>
      <div><dt>{liveViewCopy.participantId}</dt><dd className={styles.id}>{view.id}</dd></div>
      {view.lines.map(line => {
        const detail = valueDetail(line);
        return detail ? <div key={line.channel}><dt>{line.label}</dt><dd>{detail}</dd></div> : null;
      })}
    </dl>
  </Disclosure>;
}

export interface FocusedDriverProps {
  view: FocusedDriverView;
  trace: SpeedTraceView;
  traceCollapsed: boolean;
}

export function FocusedDriver({ view, trace, traceCollapsed }: FocusedDriverProps) {
  const headingId = useId();
  const traceHeadingId = useId();
  return <section className={styles.focused} aria-labelledby={headingId}>
    <div className={styles.header}>
      <h3 id={headingId} className={styles.title}>
        <span className={styles.label}>{view.label}</span>
        {view.you && <span className={styles.yourCar}>
          <span aria-hidden="true">{monitorCopy.yourCar}</span>
          <VisuallyHidden>{monitorCopy.youSpoken}</VisuallyHidden>
        </span>}
      </h3>
      {view.headerParts.length > 0 && <p className={styles.parts}>
        {view.headerParts.map((part, index) => <React.Fragment key={part}>
          {index > 0 && " - "}<span className={styles.part}>{part}</span>
        </React.Fragment>)}
      </p>}
    </div>
    <dl className={styles.lines}>
      {view.lines.map(line => {
        const state = focusedStateLine(line);
        return <div key={line.channel} className={styles.line} data-state={line.state}>
          <dt className={styles.lineLabel}>{line.label}</dt>
          <dd className={styles.lineValue}>
            <ValueCell view={line} variant="focused" />
            {state && <span className={styles.lineState} aria-hidden="true">{state}</span>}
          </dd>
        </div>;
      })}
    </dl>
    {traceCollapsed
      ? <Disclosure summary={liveViewCopy.speedTrace} className={styles.traceDisclosure}><SpeedTrace trace={trace} /></Disclosure>
      : <section className={styles.traceSection} aria-labelledby={traceHeadingId}>
        <h4 id={traceHeadingId} className={styles.traceHeading}>{liveViewCopy.speedHeading}</h4>
        <SpeedTrace trace={trace} />
      </section>}
    <FocusedDetails view={view} />
  </section>;
}
