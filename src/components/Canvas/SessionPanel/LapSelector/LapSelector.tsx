import React from "react";
import { lapLabel } from "../../../../analysis/lapLabels";
import { lapRowName } from "../../../../analysis/lapStates";
import { Props } from "./LapSelector.types";
import styles from "./LapSelector.module.scss";

export const lapRowCopy = { selected: "Selected", reference: "Ref" } as const;

export function LapSelector({ lap, names, top, height, selected, reference, active, state, style, position, setSize, optionRef, onToggle,
  onKeyDown, onFocus }: Props) {
  const details = [state.validityText, ...state.pitTexts].filter((text): text is string => Boolean(text));
  return <div ref={optionRef} role="option" aria-selected={selected} aria-posinset={position} aria-setsize={setSize}
    aria-label={lapRowName(lap, state, { selected, reference }, names)} tabIndex={active ? 0 : -1}
    className={styles.lap} data-selected={selected || undefined} style={{ top, height }}
    onClick={onToggle} onKeyDown={onKeyDown} onFocus={onFocus}>
    <span className={styles.lapHeading}>
      {selected && style && <svg className={styles.swatch} viewBox="0 0 16 8" aria-hidden="true" focusable="false" data-series="">
        <line x1="1" y1="4" x2="15" y2="4" style={{ stroke: style.colour }} strokeDasharray={style.dash || undefined} />
      </svg>}
      <span className={styles.label}>{lapLabel(lap)}</span>
      {reference && <span className={styles.ref}>{lapRowCopy.reference}</span>}
      {selected && <span className={styles.selectedWord}>{lapRowCopy.selected}</span>}
    </span>
    <span className={styles.meta}>
      <span className={styles.time}>{state.timeText}</span>
      {details.map(text => <span key={text} className={styles.flag}>{text}</span>)}
    </span>
  </div>;
}
