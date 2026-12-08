import React, { useId, useRef } from "react";
import { useStickyStack } from "../../../app/stickyStack";
import { checkCopy } from "../../../recorder/receiverChecks";
import { Button, Notice, StatusBadge, StatusGlyph } from "../../ui";
import { cx } from "../../ui/helpers";
import { liveCopy } from "./liveState";
import type { LiveNotice, LiveStateId } from "./liveState";
import { liveViewCopy } from "./useLiveView";
import type { CaptureBarModel } from "./useLiveView";
import styles from "./CaptureBar.module.scss";

const busyStates: readonly LiveStateId[] = ["starting", "saving"];

export function PrimaryAction({ model, className, reasonId }: { model: CaptureBarModel; className?: string; reasonId?: string }) {
  const { primary } = model;
  const label = primary.kind === "start" ? liveCopy.start : liveCopy.stop;
  const busyLabel = primary.busy ? primary.label : primary.kind === "start" ? liveCopy.starting : liveCopy.saving;
  const reasonElsewhere = reasonId !== undefined && primary.disabledReason !== undefined;
  return <div className={cx(styles.primary, className)}>
    <Button ref={model.primaryRef} variant="primary" busy={primary.busy} busyLabel={busyLabel}
      disabledReason={reasonElsewhere ? undefined : primary.disabledReason} aria-disabled={reasonElsewhere || undefined}
      aria-describedby={reasonElsewhere ? reasonId : undefined} onClick={model.onPrimary} data-primary-action={primary.kind}>
      {label}
    </Button>
  </div>;
}

function BarMark({ model, stateId }: { model: CaptureBarModel; stateId: LiveStateId }) {
  const { tone } = model.bar;
  if (tone === "rec") return <span className={styles.mark} aria-hidden="true"><StatusBadge tone="recording" className={styles.rec}>{liveViewCopy.rec}</StatusBadge></span>;
  if (tone === "danger") return <StatusGlyph tone="failed" className={styles.glyph} />;
  if (tone === "warn") return <StatusGlyph tone="warn" className={styles.glyph} />;
  if (busyStates.includes(stateId)) return <StatusGlyph tone="saving" className={styles.glyph} />;
  return null;
}

function LiveNoticeItem({ notice }: { notice: LiveNotice }) {
  if (notice.title) {
    return <Notice tone={notice.tone} title={notice.title} live={notice.live}>
      {notice.lead && <strong>{notice.lead} </strong>}{notice.text}
    </Notice>;
  }
  return <Notice tone={notice.tone} lead={notice.lead} live={notice.live}>{notice.text}</Notice>;
}

export interface CaptureBarProps {
  model: CaptureBarModel;
  stateId: LiveStateId;
  phone: boolean;
  monitoring: boolean;
}

function belowText(model: CaptureBarModel, phone: boolean): string {
  const { bar } = model;
  if (!phone) return "";
  return [bar.short ? bar.lead : undefined, bar.detail].filter(Boolean).join(" ");
}

export function CaptureBar({ model, stateId, phone, monitoring }: CaptureBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reasonId = useId();
  useStickyStack(ref, "view");
  const { bar } = model;
  const summary = model.summary.join(" - ");
  const below = belowText(model, phone);
  const reasonBelow = phone && monitoring ? model.primary.disabledReason : undefined;
  const retryInBar = bar.retry && !phone;
  const actionInBar = monitoring || !phone;
  const retryBelow = bar.retry && phone;
  const retry = <Button variant="secondary" onClick={model.onRetry}>{checkCopy.retry}</Button>;
  return <>
    <div ref={ref} className={styles.bar} data-tone={bar.tone} data-capture-bar>
      <div className={styles.state}>
        <p className={styles.lead}>
          <BarMark model={model} stateId={stateId} />
          <span className={styles.leadText} data-named={bar.name ? true : undefined} aria-hidden={phone && bar.short ? true : undefined}>
            {phone && bar.short ? bar.short : bar.lead}
          </span>
          {bar.name && <span className={styles.name}>{bar.name}</span>}
          {bar.detail && !phone && <span className={styles.detail}>{bar.detail}</span>}
        </p>
        {!phone && <p className={styles.summary}>{summary}</p>}
      </div>
      {(retryInBar || actionInBar) && <div className={styles.actions}>
        {retryInBar && retry}
        {actionInBar && <PrimaryAction model={model} reasonId={reasonBelow ? reasonId : undefined} />}
      </div>}
    </div>
    {(below || reasonBelow || retryBelow) && <div className={styles.below} data-tone={bar.tone}>
      {below && <p className={styles.belowText}>{below}</p>}
      {reasonBelow && <p id={reasonId} className={styles.reason}>{reasonBelow}</p>}
      {retryBelow && retry}
    </div>}
    {phone && monitoring && <p className={styles.summaryBelow}>{summary}</p>}
    <div ref={model.errorRef} tabIndex={-1} className={styles.notices}>
      {model.notices.map(notice => <LiveNoticeItem key={notice.id} notice={notice} />)}
    </div>
    {model.captureLoss && <p className={styles.loss}><StatusGlyph tone="failed" className={styles.glyph} /><span>{model.captureLoss}</span></p>}
  </>;
}
