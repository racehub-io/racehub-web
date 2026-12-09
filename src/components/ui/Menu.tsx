import React, { KeyboardEvent, ReactNode, useEffect } from "react";
import { Button, ButtonVariant } from "./Button";
import { cx, triggerReason } from "./helpers";
import { usePopup } from "./usePopup";
import { useRovingIndex } from "./useRovingIndex";
import styles from "./Menu.module.scss";

export interface MenuItem {
  id: string;
  label: string;
  description?: string;
  disabledReason?: string;
  onSelect(): void;
}

export interface MenuProps {
  label: ReactNode;
  items: ReadonlyArray<MenuItem>;
  note?: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerLabel?: string;
  triggerDisabledReason?: string;
  triggerDescribedBy?: string;
  align?: "start" | "end";
  className?: string;
}

function useMenu(items: ReadonlyArray<MenuItem>, canOpen: boolean) {
  const popup = usePopup();
  const roving = useRovingIndex(items.length);
  const { open } = popup;
  const { focusItem, focusIndex } = roving;
  const openAt = (index: number) => {
    if (!canOpen) return;
    roving.setFocusIndex(index);
    popup.setOpen(true);
  };
  useEffect(() => {
    if (open && items.length) focusItem(focusIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Set the initial focus only when the menu opens.
  }, [open]);
  const select = (item: MenuItem) => {
    if (item.disabledReason) return;
    popup.close(true);
    item.onSelect();
  };
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openAt(event.key === "ArrowDown" ? 0 : Math.max(0, items.length - 1));
    }
  };
  const onMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Tab") {
      popup.close(false);
      return;
    }
    roving.onKeyDown(event);
  };
  const onTriggerClick = () => (popup.open ? popup.close(false) : openAt(0));
  return { popup, roving, select, onTriggerKeyDown, onMenuKeyDown, onTriggerClick };
}

export function Menu({ label, items, note, triggerVariant = "secondary", triggerLabel, triggerDisabledReason,
  triggerDescribedBy, align = "start", className }: MenuProps) {
  const { popup, roving, select, onTriggerKeyDown, onMenuKeyDown, onTriggerClick } =
    useMenu(items, !triggerDisabledReason && (items.length > 0 || Boolean(note)));
  const noteId = `${popup.popupId}-note`;
  return <div ref={popup.rootRef} className={cx(styles.menu, className)} onBlur={popup.onBlur}>
    <Button ref={popup.triggerRef} id={popup.triggerId} variant={triggerVariant} aria-label={triggerLabel}
      aria-haspopup="menu" aria-expanded={popup.open} aria-controls={popup.open ? popup.popupId : undefined}
      {...triggerReason(triggerDisabledReason, triggerDescribedBy)} onClick={onTriggerClick} onKeyDown={onTriggerKeyDown}>
      {label}
      <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4" /></svg>
    </Button>
    {popup.open && <div ref={popup.popupRef} className={styles.popup} data-align={align}>
      {note && <p id={noteId} className={styles.note}>{note}</p>}
      {items.length > 0 && <ul id={popup.popupId} role="menu" aria-labelledby={popup.triggerId}
        aria-describedby={note ? noteId : undefined} className={styles.list} onKeyDown={onMenuKeyDown}>
        {items.map((item, index) => {
          const descriptionId = `${popup.popupId}-${index}`;
          const detail = Boolean(item.description || item.disabledReason);
          return <li key={item.id} role="none">
            <button ref={roving.itemRef(index)} type="button" role="menuitem" className={styles.item}
              tabIndex={index === roving.focusIndex ? 0 : -1}
              aria-disabled={item.disabledReason ? true : undefined}
              aria-describedby={detail ? descriptionId : undefined}
              onClick={() => select(item)}>
              <span className={styles.itemLabel}>{item.label}</span>
              {detail && <span id={descriptionId} className={styles.itemDetail}>
                {item.description && <span>{item.description}</span>}
                {item.disabledReason && <span>{item.disabledReason}</span>}
              </span>}
            </button>
          </li>;
        })}
      </ul>}
    </div>}
  </div>;
}
