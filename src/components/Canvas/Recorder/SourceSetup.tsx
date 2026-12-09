import React, { ChangeEvent, useId } from "react";
import { Button, Disclosure, Field, Segmented, Select, VisuallyHidden } from "../../ui";
import { cx } from "../../ui/helpers";
import { setupCopy } from "./setupCopy";
import type { CopyLine, SetupOption } from "./setupCopy";
import { liveViewCopy } from "./useLiveView";
import type { SourceSetupModel } from "./useLiveView";
import styles from "./SourceSetup.module.scss";

function optionLabel<T extends string>(options: ReadonlyArray<SetupOption<T>>, value: T): string {
  return options.find(option => option.value === value)?.label ?? value;
}

function pick<T extends string>(options: ReadonlyArray<SetupOption<T>>, apply: (value: T) => void) {
  return (event: ChangeEvent<HTMLSelectElement>) => {
    const option = options.find(item => item.value === event.target.value && !item.disabled);
    if (option) apply(option.value);
  };
}

function SourceLine({ line }: { line: CopyLine }) {
  return <p className={styles.line}>
    {line.text}
    {line.module && <> <a className={styles.module} href={line.module.url} target="_blank" rel="noreferrer">
      {line.module.id}<VisuallyHidden> {liveViewCopy.newTab}</VisuallyHidden>
    </a></>}
  </p>;
}

function SourceLines({ model }: { model: SourceSetupModel }) {
  const lines = [...model.sourceLines, model.engineLine];
  const [first, ...rest] = lines;
  return <div className={styles.lines}>
    <SourceLine line={first} />
    {rest.length > 0 && <Disclosure summary={liveViewCopy.aboutEngine} className={styles.about}>
      <div className={styles.lines}>{rest.map(line => <SourceLine key={line.text} line={line} />)}</div>
    </Disclosure>}
    {lines.some(line => line.help) && <Button variant="quiet" className={styles.help} onClick={model.openSourcesHelp}>
      {liveViewCopy.sourcesHelp}
    </Button>}
  </div>;
}

function SetupForm({ model }: { model: SourceSetupModel }) {
  const nativeReason = model.engines.find(option => option.disabled)?.reason;
  const { values } = model;
  return <div className={styles.form}>
    <div className={styles.fields}>
      <Select label={setupCopy.game} value={values.simulator} onChange={pick(model.games, model.setSimulator)}
        options={model.games.map(option => ({ value: option.value, label: option.label }))} />
      <Select label={setupCopy.engine} value={values.engine} onChange={pick(model.engines, model.setEngine)} hint={nativeReason}
        options={model.engines.map(option => ({ value: option.value, label: option.label, disabled: option.disabled }))} />
      <div className={styles.choice}>
        <span className={styles.label} aria-hidden="true">{setupCopy.drivers}</span>
        <Segmented label={setupCopy.drivers} value={values.scope} onChange={model.setScope}
          options={model.scopes.map(option => ({ value: option.value, label: option.label }))} />
      </div>
      {model.showRate && <Field label={setupCopy.rate} value={values.sampleHz} inputMode="numeric" autoComplete="off"
        error={model.rateError} onChange={event => model.setSampleHz(event.target.value)} />}
      <Field className={styles.wide} label={setupCopy.name} value={values.name} maxLength={model.nameMaxLength} autoComplete="off" spellCheck={false}
        hint={model.nameHint} error={model.nameError} onChange={event => model.setName(event.target.value)} />
      <div className={cx(styles.port, styles.wide)}>
        <span className={styles.label}>{setupCopy.port}</span>
        <span className={styles.portValue}>{model.port}</span>
        <span className={styles.hint}>{model.portNote}</span>
      </div>
    </div>
    <SourceLines model={model} />
  </div>;
}

function LockedSetup({ model }: { model: SourceSetupModel }) {
  const { values } = model;
  const items = [
    { label: setupCopy.game, value: optionLabel(model.games, values.simulator) },
    { label: setupCopy.engine, value: optionLabel(model.engines, values.engine) },
    { label: setupCopy.drivers, value: optionLabel(model.scopes, values.scope) },
    ...(model.showRate ? [{ label: setupCopy.rate, value: values.sampleHz }] : []),
    ...(values.name ? [{ label: setupCopy.name, value: values.name }] : []),
    { label: setupCopy.port, value: model.port },
  ];
  return <section className={styles.locked}>
    <Disclosure summary={liveViewCopy.sourceLocked} headingLevel={2}>
      <dl className={styles.values}>
        {items.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
      </dl>
      <SourceLines model={model} />
    </Disclosure>
  </section>;
}

export interface SourceSetupProps {
  model: SourceSetupModel;
  summary: string;
  collapsed: boolean;
}

export function SourceSetup({ model, summary, collapsed }: SourceSetupProps) {
  const headingId = useId();
  if (model.locked) return <LockedSetup model={model} />;
  if (collapsed) {
    return <section className={styles.source}>
      <Disclosure headingLevel={2} summary={<>
        <span className={styles.stage}>{liveViewCopy.source}</span>
        <span className={styles.summary}>{summary}</span>
        <span className={styles.edit}>{liveViewCopy.edit}</span>
      </>}>
        <SetupForm model={model} />
      </Disclosure>
    </section>;
  }
  return <section className={styles.source} aria-labelledby={headingId}>
    <h2 id={headingId} className={styles.heading}>{liveViewCopy.source}</h2>
    <SetupForm model={model} />
  </section>;
}
