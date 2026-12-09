import React, { ReactNode, useState } from "react";
import { Button, Menu, Sheet } from "../ui";
import type { MenuItem } from "../ui";
import { presets } from "./config";
import { viewMenuCopy, presetDescription } from "../../analysis/viewMenuCopy";
import type { PresetKey } from "../../analysis/useAnalysisWorkspace";
import styles from "./AnalyseToolbar.module.scss";

export interface ViewMenuProps {
  simulator?: string;
  disabledReason?: string;
  describedBy?: string;
  onPreset(key: PresetKey): void;
  onReset(): void;
}

const presetKeys = Object.keys(presets) as PresetKey[];

function items({ simulator, onPreset, onReset }: ViewMenuProps): MenuItem[] {
  return [
    ...presetKeys.map(key => ({ id: key, label: presets[key].label, description: presetDescription(presets[key].channels, simulator),
      onSelect: () => onPreset(key) })),
    { id: "reset", label: viewMenuCopy.reset, description: viewMenuCopy.resetDetail, onSelect: onReset },
  ];
}

export function ViewMenu(props: ViewMenuProps) {
  return <Menu label={viewMenuCopy.label} items={items(props)} triggerDisabledReason={props.disabledReason}
    triggerDescribedBy={props.describedBy} />;
}

export function ViewSheet({ props, children }: { props: ViewMenuProps; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <Button variant="secondary" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{viewMenuCopy.label}</Button>
    <Sheet open={open} onClose={close} title={viewMenuCopy.sheetTitle} variant="full">
      <div className={styles.sheet}>
        {children}
        <section className={styles.sheetSection} aria-labelledby="view-presets">
          <h3 id="view-presets" className={styles.sheetTitle}>{viewMenuCopy.presets}</h3>
          {props.disabledReason && <p className={styles.hint}>{props.disabledReason}</p>}
          {!props.disabledReason && items(props).map(item => <div key={item.id} className={styles.sheetItem}>
            <Button variant="secondary" onClick={() => { item.onSelect(); close(); }}>{item.label}</Button>
            {item.description && <span className={styles.hint}>{item.description}</span>}
          </div>)}
        </section>
      </div>
    </Sheet>
  </>;
}
