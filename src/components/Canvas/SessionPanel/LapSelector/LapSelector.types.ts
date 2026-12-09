import type { KeyboardEvent } from "react";
import type { SharedNames } from "../../../../analysis/lapLabels";
import type { LapState } from "../../../../analysis/lapStates";
import type { SeriesStyle } from "../../../../analysis/seriesColours";
import type { Lap } from "../../../../types";

export interface Props {
  lap: Lap;
  names: SharedNames;
  top: number;
  height: number;
  selected: boolean;
  reference: boolean;
  active: boolean;
  state: LapState;
  style?: SeriesStyle;
  position: number;
  setSize: number;
  optionRef(element: HTMLElement | null): void;
  onToggle(): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  onFocus(): void;
}
