import React from "react";
import { Disclosure } from "../../ui";
import type { DetailGroup } from "./liveState";
import { liveViewCopy } from "./useLiveView";
import styles from "./Recorder.module.scss";

function TimingGroup({ group }: { group: DetailGroup }) {
  return <div className={styles.timingGroup}>
    <h3 className={styles.timingTitle}>{group.title}</h3>
    <dl className={styles.timingList}>
      {group.items.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
    </dl>
    {group.notes.map(note => <p key={note} className={styles.timingNote}>{note}</p>)}
  </div>;
}

export function TimingDetails({ groups }: { groups: readonly DetailGroup[] }) {
  return <Disclosure summary={liveViewCopy.timing} headingLevel={2} className={styles.timing}>
    <div className={styles.timingGroups}>
      {groups.map(group => <TimingGroup key={group.title} group={group} />)}
    </div>
  </Disclosure>;
}
