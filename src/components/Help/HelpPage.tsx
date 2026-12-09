import React from "react";
import { Link } from "react-router-dom";
import { routePath } from "../../app/routes";
import type { HelpTopicId } from "../../app/routes";
import { useAppRoute } from "../../app/useAppRoute";
import { HelpContent } from "./HelpContent";
import { buildTopicIds, helpTopicTitles } from "./helpRegistry";
import styles from "./HelpContent.module.scss";

const defaultTopic: HelpTopicId = "get-started";

function usePageTopic(): HelpTopicId {
  const route = useAppRoute();
  return route?.name === "help" && route.topic ? route.topic : defaultTopic;
}

export function HelpPage() {
  const topic = usePageTopic();
  return <div className={styles.page}>
    <h1 data-route-heading tabIndex={-1}>Help</h1>
    <div className={styles.pageGrid}>
      <nav aria-label="Help topics">
        <ul className={styles.topicList}>{buildTopicIds.map(id => <li key={id}>
          <Link className={styles.topicLink} to={routePath({ name: "help", topic: id })}
            aria-current={id === topic ? "page" : undefined}>{helpTopicTitles[id]}</Link>
        </li>)}</ul>
      </nav>
      <HelpContent topic={topic} headingLevel={2} />
    </div>
  </div>;
}
