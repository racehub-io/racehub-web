import React, { useId } from "react";
import { Link } from "react-router-dom";
import { useShortcutSetting } from "../../app/shortcuts";
import type { HelpTopicId } from "../../app/routes";
import { browserOnly } from "../../runtime";
import { Button, Notice, Segmented, VisuallyHidden } from "../ui";
import type { SegmentedOption } from "../ui";
import { helpTopicTitles, topicErrorText, topicUnavailableText, useHelpTopic } from "./helpRegistry";
import type { HelpBlock } from "./helpTypes";
import styles from "./HelpContent.module.scss";

export interface HelpContentProps {
  topic: HelpTopicId;
  headingLevel: 2 | 3;
  onNavigate?(): void;
}

const shortcutOptions: ReadonlyArray<SegmentedOption<"on" | "off">> = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

function isInternalHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

export function ShortcutSetting() {
  const [on, setOn] = useShortcutSetting();
  return <div className={styles.setting}>
    <p className={styles.settingLabel} aria-hidden="true">Character key shortcuts</p>
    <Segmented label="Character key shortcuts" options={shortcutOptions} value={on ? "on" : "off"}
      onChange={value => setOn(value === "on")} />
    <p className={styles.hint}>{browserOnly
      ? "This setting controls g then s or a, and the ? and / keys."
      : "This setting controls g then l, s or a, and the ? and / keys."}</p>
  </div>;
}

function HelpLink({ label, href, onNavigate }: { label: string; href: string; onNavigate?(): void }) {
  if (isInternalHref(href)) return <Link to={href} onClick={onNavigate}>{label}</Link>;
  return <a href={href} target="_blank" rel="noreferrer">{label}<VisuallyHidden> (opens in a new tab)</VisuallyHidden></a>;
}

function Preformatted({ label, text }: { label: string; text: string }) {
  const labelId = useId();
  return <figure className={styles.figure}>
    <figcaption id={labelId} className={styles.figureLabel}>{label}</figcaption>
    <pre className={styles.pre} role="group" aria-labelledby={labelId} tabIndex={0}>{text}</pre>
  </figure>;
}

function Block({ block, onNavigate }: { block: HelpBlock; onNavigate?(): void }) {
  switch (block.kind) {
    case "paragraph":
      return <p>{block.text}</p>;
    case "list":
      return <ul className={styles.list}>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
    case "table":
      return <div className={styles.tableWrap} role="group" aria-label={block.caption} tabIndex={0}>
        <table className={styles.table}>
          <caption>{block.caption}</caption>
          <thead><tr>{block.head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead>
          <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>
            {row.map((cell, index) => index === 0 ? <th key={index} scope="row">{cell}</th> : <td key={index}>{cell}</td>)}
          </tr>)}</tbody>
        </table>
      </div>;
    case "links":
      return <ul className={styles.links}>{block.items.map(item => <li key={`${item.label} ${item.href}`}>
        <HelpLink label={item.label} href={item.href} onNavigate={onNavigate} />
      </li>)}</ul>;
    case "preformatted":
      return <Preformatted label={block.label} text={block.text} />;
    case "shortcut-settings":
      return <ShortcutSetting />;
  }
}

export function HelpContent({ topic, headingLevel, onNavigate }: HelpContentProps) {
  const { state, retry } = useHelpTopic(topic);
  const headingId = useId();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  if (state.status === "loading") return <p className={styles.status}>Loading help...</p>;
  if (state.status === "ready") {
    return <article className={styles.content} aria-labelledby={headingId}>
      <Heading id={headingId} className={styles.title}>{state.topic.title}</Heading>
      {state.topic.summary && <p className={styles.summary}>{state.topic.summary}</p>}
      {state.topic.blocks.map((block, index) => <Block key={index} block={block} onNavigate={onNavigate} />)}
    </article>;
  }
  return <div className={styles.content}>
    <Heading className={styles.title}>{helpTopicTitles[topic]}</Heading>
    {state.status === "error"
      ? <Notice tone="error" actions={<Button onClick={retry}>Retry</Button>}>{topicErrorText}</Notice>
      : <p>{topicUnavailableText}</p>}
    {topic === "keyboard" && <ShortcutSetting />}
  </div>;
}
