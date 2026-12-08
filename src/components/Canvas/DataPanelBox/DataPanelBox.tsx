import React, { useId } from "react";
import { Button, Menu, Panel } from "../../ui";
import type { MenuItem } from "../../ui";
import { panelCopy } from "../../../analysis/panelCopy";
import { Props } from "./DataPanelBox.types";
import styles from "./DataPanelBox.module.scss";

function menuItems({ titleText, collapsed, focused, move, onReplace, onToggleCollapse, onToggleFocus, onRemove }: Props): MenuItem[] {
  return [
    ...(onReplace ? [{ id: "replace", label: panelCopy.replaceChannel, onSelect: onReplace }] : []),
    ...(move ? [
      { id: "up", label: panelCopy.moveUp, disabledReason: move.canUp ? undefined : panelCopy.first, onSelect: () => move.onMove(-1) },
      { id: "down", label: panelCopy.moveDown, disabledReason: move.canDown ? undefined : panelCopy.last, onSelect: () => move.onMove(1) },
    ] : []),
    { id: "collapse", label: collapsed ? panelCopy.expand : panelCopy.collapse, onSelect: onToggleCollapse },
    { id: "focus", label: focused ? panelCopy.exitFocus : panelCopy.focus, onSelect: onToggleFocus },
    { id: "remove", label: panelCopy.removeNamed(titleText), onSelect: onRemove },
  ];
}

function Actions(props: Props & { bodyId: string }) {
  const { titleText, collapsed, focused, compact, move, onToggleCollapse, onToggleFocus, onRemove, bodyId } = props;
  if (compact) {
    return <Menu label={panelCopy.more} triggerLabel={panelCopy.actionsFor(titleText)} triggerVariant="quiet" align="end"
      items={menuItems(props)} />;
  }
  return <>
    {move && <Button variant="quiet" data-move={`${move.id}:up`} aria-label={panelCopy.moveUpNamed(titleText)}
      disabledReason={move.canUp ? undefined : panelCopy.first} hideDisabledReason onClick={() => move.onMove(-1)}>{panelCopy.moveUp}</Button>}
    {move && <Button variant="quiet" data-move={`${move.id}:down`} aria-label={panelCopy.moveDownNamed(titleText)}
      disabledReason={move.canDown ? undefined : panelCopy.last} hideDisabledReason onClick={() => move.onMove(1)}>{panelCopy.moveDown}</Button>}
    <Button variant="quiet" aria-expanded={!collapsed} aria-controls={bodyId} aria-label={`${collapsed ? panelCopy.expand : panelCopy.collapse} ${titleText}`}
      onClick={onToggleCollapse}>{collapsed ? panelCopy.expand : panelCopy.collapse}</Button>
    <Button variant="quiet" aria-pressed={focused} aria-label={focused ? panelCopy.exitFocusNamed(titleText) : panelCopy.focusNamed(titleText)}
      data-focus-toggle="" onClick={onToggleFocus}>{focused ? panelCopy.exitFocus : panelCopy.focus}</Button>
    <Button variant="quiet" aria-label={panelCopy.removeNamed(titleText)} onClick={onRemove}>{panelCopy.remove}</Button>
  </>;
}

export function DataPanelBox(props: Props) {
  const bodyId = useId();
  const { title, subtitle, status = "ready", statusText, collapsed, focused, className, children } = props;
  return <Panel className={[styles.dataPanelBox, className].filter(Boolean).join(" ")} title={title} collapsed={collapsed}
    bodyId={bodyId} status={status} statusText={statusText} actions={<Actions {...props} bodyId={bodyId} />}>
    <div className={styles.content} data-focused={focused || undefined}>
      {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
      {children}
    </div>
  </Panel>;
}
