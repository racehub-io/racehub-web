import { browserOnly } from "../../../runtime.ts";
import type { HelpBlock, HelpTopic } from "../helpTypes";

function globalKeys(pagesBuild: boolean): HelpBlock {
  const goKeys = pagesBuild ? "g then s or a" : "g then l, s or a";
  const goAction = pagesBuild ? "Go to Sessions or Analyse." : "Go to Live, Sessions or Analyse.";
  return {
    kind: "table",
    caption: "Everywhere",
    head: ["Key", "Action"],
    rows: [
      ["Tab, Shift+Tab", "Move to the next or previous control. The first stop is Skip to main content."],
      [goKeys, `${goAction} Character key shortcut.`],
      ["?", "Open Help. Character key shortcut."],
      ["/", "Move focus to the search field of this view. Character key shortcut."],
      ["Escape", "Close the top menu, popover, sheet, drawer or confirm. Focus returns to the control that opened it."],
    ],
  };
}

function shortcutNotes(pagesBuild: boolean): HelpBlock {
  return {
    kind: "list",
    items: [
      "Character key shortcuts work only when focus is not in a text field.",
      "They do nothing while a menu, popover, sheet, drawer or confirm is open.",
      ...(pagesBuild ? [] : ["No key starts or stops a recording. Start recording and Stop and save are buttons only."]),
      "After a change of view, focus moves to the view heading.",
    ],
  };
}

const liveKeys: HelpBlock = {
  kind: "table",
  caption: "Live drivers table",
  head: ["Key", "Action"],
  rows: [
    ["Up, Down", "Move to the previous or next driver. The table is one Tab stop."],
    ["Home, End", "Move to the first or last driver."],
    ["Page Up, Page Down", "Move one page of drivers."],
    ["Enter, Space", "Select the driver for the focused driver panel."],
  ],
};

const sessionKeys: HelpBlock = {
  kind: "table",
  caption: "Sessions list",
  head: ["Key", "Action"],
  rows: [
    ["Up, Down", "Move to the previous or next session."],
    ["Home, End", "Move to the first or last session."],
    ["Enter", "Select the session and show its details."],
    ["Escape", "Cancel Rename."],
  ],
};

const plotKeys: HelpBlock = {
  kind: "table",
  caption: "Analyse chart, with focus on the plot",
  head: ["Key", "Action"],
  rows: [
    ["Left, Right", "Move the cursor 1 % of the visible range."],
    ["Shift+Left, Shift+Right, Page Up, Page Down", "Move the cursor 10 % of the visible range."],
    ["Home, End", "Move the cursor to the ends of the range."],
    ["Enter", "Set the range start at the cursor. Enter again sets the end."],
    ["Escape", "Cancel a range that you started."],
    ["Delete, Backspace", "Clear the range."],
    ["f", "Focus or unfocus this chart."],
  ],
};

const lapKeys: HelpBlock = {
  kind: "table",
  caption: "Analyse lap list",
  head: ["Key", "Action"],
  rows: [
    ["Up, Down", "Move between laps."],
    ["Home, End", "Move to the first or last lap."],
    ["Space, Enter", "Select or deselect the lap."],
    ["r", "Set the focused selected lap as the reference."],
  ],
};

const settingNote: HelpBlock = {
  kind: "paragraph",
  text: "Turn character key shortcuts off if they conflict with your screen reader or other tools. This browser keeps the setting.",
};

export function keyboardTopic(pagesBuild: boolean): HelpTopic {
  return {
    id: "keyboard",
    title: "Keyboard",
    summary: "Use RaceHub with the keyboard. Character key shortcuts can be turned off.",
    blocks: [
      globalKeys(pagesBuild), shortcutNotes(pagesBuild), settingNote, { kind: "shortcut-settings" },
      ...(pagesBuild ? [] : [liveKeys]), sessionKeys, plotKeys, lapKeys,
      { kind: "paragraph", text: "These keys act only while their part of the page has focus." },
    ],
  };
}

const topic: HelpTopic = keyboardTopic(browserOnly);

export default topic;
