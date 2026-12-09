import React from "react";
import { Link } from "react-router-dom";
import { closeHelp, openHelp, useHelpState } from "../../app/help";
import { routePath } from "../../app/routes";
import { phoneQuery, useMediaQuery } from "../../app/useMediaQuery";
import { Drawer, Sheet } from "../ui";
import { HelpContent } from "./HelpContent";
import { buildTopicIds, helpTopicTitles } from "./helpRegistry";
import styles from "./HelpDrawer.module.scss";

const helpTitle = "Help";

export function HelpDrawer() {
  const { open, topic } = useHelpState();
  const phone = useMediaQuery(phoneQuery);
  const body = <div className={styles.body}>
    <nav aria-label="Help topics">
      <ul className={styles.topics}>{buildTopicIds.map(id => <li key={id}>
        <button type="button" className={styles.topic} aria-current={id === topic ? "true" : undefined}
          onClick={() => openHelp(id)}>{helpTopicTitles[id]}</button>
      </li>)}</ul>
    </nav>
    <HelpContent topic={topic} headingLevel={3} onNavigate={closeHelp} />
  </div>;
  const footer = <Link className={styles.pageLink} to={routePath({ name: "help", topic })} onClick={closeHelp}>Open as a page</Link>;
  return phone
    ? <Sheet open={open} onClose={closeHelp} title={helpTitle} variant="full" footer={footer}>{body}</Sheet>
    : <Drawer open={open} onClose={closeHelp} title={helpTitle} modal={false} footer={footer}>{body}</Drawer>;
}
