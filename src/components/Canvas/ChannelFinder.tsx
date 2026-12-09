import React, { ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { Button, SearchField, Sheet } from "../ui";
import type { ButtonVariant } from "../ui";
import { useControllableState } from "../ui/useControllableState";
import { usePopup } from "../ui/usePopup";
import { catalogueCopy, searchCatalogue } from "../../analysis/channelCatalogue";
import type { CatalogueItem, ChannelCatalogue } from "../../analysis/channelCatalogue";
import { finderCopy } from "../../analysis/finderCopy";
import type { FinderMode } from "../../analysis/useAnalyseView";
import type { WorkspaceCheck } from "../../analysis/workspaceModel";
import styles from "./ChannelFinder.module.scss";

export interface FinderTrigger {
  id: string;
  label: ReactNode;
  ariaLabel?: string;
  variant?: ButtonVariant;
  className?: string;
}

export interface ChannelFinderProps {
  mode: FinderMode;
  title: string;
  catalogue: ChannelCatalogue;
  check(parameter: string): WorkspaceCheck;
  onPick(parameter: string): boolean;
  phone: boolean;
  trigger: FinderTrigger;
  align?: "start" | "end";
  current?: string;
  open?: boolean;
  onOpenChange?(open: boolean): void;
}

interface ListProps {
  catalogue: ChannelCatalogue;
  check(parameter: string): WorkspaceCheck;
  pick(parameter: string): void;
  current?: string;
  searchRef: React.RefObject<HTMLInputElement>;
}

function FinderItem({ item, check, pick, current }: { item: CatalogueItem; check: ListProps["check"]; pick: ListProps["pick"]; current?: string }) {
  const id = useId();
  const result = item.key === current ? { ok: false as const, reason: finderCopy.current } : check(item.key);
  const reason = result.ok ? undefined : result.reason;
  return <li>
    <button type="button" className={styles.item} aria-disabled={reason ? true : undefined}
      aria-describedby={`${id}-detail`} onClick={() => { if (!reason) pick(item.key); }}>
      <span className={styles.itemHead}>
        <span className={styles.itemLabel}>{item.info.label}</span>
        {item.unitText && <span className={styles.itemUnit}>{item.unitText}</span>}
        <code className={styles.itemKey}>{item.key}</code>
      </span>
      <span id={`${id}-detail`} className={styles.itemDetail}>
        <span data-state={item.availability.state}>{item.availability.text}</span>
        {reason && <span className={styles.itemReason}>{reason}</span>}
      </span>
    </button>
  </li>;
}

function FinderList({ catalogue, check, pick, current, searchRef }: ListProps) {
  const [query, setQuery] = useState("");
  const headingId = useId();
  const groups = useMemo(() => searchCatalogue(catalogue, query), [catalogue, query]);
  const searching = query.trim() !== "";
  return <div className={styles.finder}>
    <SearchField ref={searchRef} label={finderCopy.search} hint={finderCopy.searchHint} value={query}
      data-shortcut-search="" onChange={event => setQuery(event.currentTarget.value)} />
    <p className={styles.count}>{finderCopy.count(catalogue.keys.length, catalogue.axis)}</p>
    {!catalogue.lapCount && <p className={styles.empty}>{catalogueCopy.noLap}</p>}
    {catalogue.lapCount > 0 && !catalogue.keys.length && <p className={styles.empty}>{catalogueCopy.noValues}</p>}
    {searching && !groups.length && catalogue.keys.length > 0 && <p className={styles.empty}>{finderCopy.noMatch(query.trim())}</p>}
    {!searching && catalogue.recommended.length > 0 && <section className={styles.group} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.groupTitle}>{finderCopy.recommended}</h3>
      <ul className={styles.list}>{catalogue.recommended.map(item =>
        <FinderItem key={item.key} item={item} check={check} pick={pick} current={current} />)}</ul>
    </section>}
    {groups.map(group => <section key={group.id} className={styles.group}>
      <h3 className={styles.groupTitle}>{group.heading}</h3>
      <ul className={styles.list}>{group.items.map(item =>
        <FinderItem key={item.key} item={item} check={check} pick={pick} current={current} />)}</ul>
    </section>)}
  </div>;
}

function useFinderPick(onPick: ChannelFinderProps["onPick"], close: () => void) {
  return (parameter: string) => { if (onPick(parameter)) close(); };
}

function FinderPopover(props: ChannelFinderProps) {
  const { trigger, title, align = "start" } = props;
  const popup = usePopup({ open: props.open, onOpenChange: props.onOpenChange });
  const searchRef = useRef<HTMLInputElement>(null);
  const pick = useFinderPick(props.onPick, () => popup.close(false));
  useEffect(() => { if (popup.open) searchRef.current?.focus(); }, [popup.open]);
  return <div ref={popup.rootRef} className={styles.popover} onBlur={popup.onBlur}>
    <Button ref={popup.triggerRef} id={trigger.id} variant={trigger.variant ?? "secondary"} className={trigger.className}
      aria-label={trigger.ariaLabel} aria-haspopup="dialog" aria-expanded={popup.open}
      aria-controls={popup.open ? popup.popupId : undefined} onClick={popup.toggle}>{trigger.label}</Button>
    {popup.open && <div id={popup.popupId} role="dialog" aria-label={title} className={styles.panel} data-align={align}>
      <FinderList catalogue={props.catalogue} check={props.check} pick={pick} current={props.current} searchRef={searchRef} />
    </div>}
  </div>;
}

function FinderSheet(props: ChannelFinderProps) {
  const { trigger, title } = props;
  const [open, setOpen] = useControllableState(props.open, false, props.onOpenChange);
  const searchRef = useRef<HTMLInputElement>(null);
  const pick = useFinderPick(props.onPick, () => setOpen(false));
  return <>
    <Button id={trigger.id} variant={trigger.variant ?? "secondary"} className={trigger.className} aria-label={trigger.ariaLabel}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{trigger.label}</Button>
    <Sheet open={open} onClose={() => setOpen(false)} title={title} variant="full" initialFocus={searchRef}>
      <FinderList catalogue={props.catalogue} check={props.check} pick={pick} current={props.current} searchRef={searchRef} />
    </Sheet>
  </>;
}

export function ChannelFinder(props: ChannelFinderProps) {
  return props.phone ? <FinderSheet {...props} /> : <FinderPopover {...props} />;
}
