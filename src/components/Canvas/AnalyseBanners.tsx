import React from "react";
import { Button, Notice } from "../ui";
import { analyseCopy } from "../../analysis/analyseModel";
import { useAnalyseBanners, useComparisonSave } from "../../analysis/useAnalyseBanners";
import styles from "./Canvas.module.scss";

export function AnalyseBanners({ say }: { say(text: string): void }) {
  const { banner, keep, openSaved, returnToPrevious } = useAnalyseBanners();
  const save = useComparisonSave(say);
  if (banner.kind === "none") return null;
  if (banner.kind === "preview") {
    return <div className={styles.banner}>
      <Notice tone="warn" title={banner.text} actions={banner.returnLabel &&
        <Button variant="secondary" onClick={returnToPrevious}>{banner.returnLabel}</Button>} />
    </div>;
  }
  if (banner.kind === "preview-ended") {
    return <div className={styles.banner}>
      <Notice tone="info" title={banner.text} actions={<>
        {banner.savedId && <Button variant="primary" onClick={openSaved}>{analyseCopy.openSaved}</Button>}
        {banner.returnLabel && <Button variant="secondary" onClick={returnToPrevious}>{banner.returnLabel}</Button>}
        <Button variant="quiet" onClick={keep}>{analyseCopy.keepPreview}</Button>
      </>} />
    </div>;
  }
  return <div className={styles.banner}>
    <Notice tone="warn" title={banner.text} actions={<>
      <Button variant="primary" busy={save.busy} busyLabel={analyseCopy.saving} onClick={save.run}>{analyseCopy.saveComparison}</Button>
      {banner.kind === "held-comparison" && <Button variant="secondary" onClick={returnToPrevious}>{analyseCopy.returnToComparison}</Button>}
    </>} />
    {save.error && <Notice tone="error" live="alert">{save.error}</Notice>}
  </div>;
}
