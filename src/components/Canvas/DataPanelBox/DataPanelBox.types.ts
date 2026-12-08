import type { ReactNode } from "react";
import type { PanelStatus } from "../../ui";

export interface PanelMove {
  id: string;
  canUp: boolean;
  canDown: boolean;
  onMove(direction: -1 | 1): void;
}

export interface Props {
  title: ReactNode;
  titleText: string;
  subtitle?: ReactNode;
  status?: PanelStatus;
  statusText?: string;
  collapsed: boolean;
  focused: boolean;
  compact: boolean;
  move?: PanelMove;
  onReplace?(): void;
  onToggleCollapse(): void;
  onToggleFocus(): void;
  onRemove(): void;
  className?: string;
  children?: ReactNode;
}
