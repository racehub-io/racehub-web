import { appVersion, moduleLinks, repoFileUrl, sourceRef } from "../../../app/buildInfo.ts";
import { sourceCodeUrl } from "../../../runtime.ts";
import type { HelpTopic } from "../helpTypes";
import { licensingText, thirdPartyNoticesText } from "./licenceTexts.ts";

const topic: HelpTopic = {
  id: "about",
  title: "About",
  summary: "RaceHub is a free, open source racing telemetry workspace. Its own contributions are dedicated under CC0 1.0.",
  blocks: [
    {
      kind: "table",
      caption: "This build",
      head: ["Item", "Value"],
      rows: [["Version", appVersion], ["Source ref", sourceRef]],
    },
    { kind: "paragraph", text: "Licence scope, quoted from LICENSING.md:" },
    {
      kind: "list",
      items: [
        "RaceHub applies CC0 1.0 Universal to the copyright and related rights it owns in its original source contributions to this repository.",
        "This dedication grants only rights that RaceHub owns.",
        "It does not grant trademark or patent rights.",
      ],
    },
    { kind: "paragraph", text: "Material with separate rights, quoted from LICENSING.md:" },
    {
      kind: "list",
      items: [
        "Dependencies, SDKs, copied third-party code, artwork, logos, recordings, and data retain their own terms.",
        "All third-party libraries, flag artwork, logos, and interface graphics retain their existing rights.",
      ],
    },
    { kind: "paragraph", text: "Games, recordings and maintenance:" },
    {
      kind: "list",
      items: [
        "The racing games are separate products. No project licence grants game account access.",
        "Recordings can contain driver names and other personal data. Share a recording only when you have permission.",
        "Maintenance depends on contributor time. No response time or release schedule is promised.",
      ],
    },
    { kind: "paragraph", text: "Dependency licences: not yet generated." },
    { kind: "paragraph", text: "The third-party notices below cover the recorded test packets. They do not list the libraries in this build." },
    {
      kind: "links",
      items: [
        { label: "Source code", href: sourceCodeUrl },
        { label: "Licence scope (LICENSING.md)", href: repoFileUrl("LICENSING.md") },
        { label: "CC0 1.0 Universal text", href: repoFileUrl("LICENSES/CC0-1.0.txt") },
        { label: "Third-party notices", href: repoFileUrl("THIRD-PARTY-NOTICES.txt") },
        { label: "Recorded test packets licence (MIT)", href: repoFileUrl("tests/recordings/LICENSE") },
        { label: "Protocol notice", href: repoFileUrl("server/protocols/NOTICE") },
        { label: "Contribute", href: repoFileUrl("CONTRIBUTING.md") },
        { label: "Security", href: repoFileUrl("SECURITY.md") },
      ],
    },
    { kind: "paragraph", text: "RaceHub modules and their roles:" },
    { kind: "links", items: moduleLinks.map(module => ({ label: `${module.id}: ${module.role} (${module.platform})`, href: module.url })) },
    { kind: "paragraph", text: "Earlier repositories (racehub-client-python, rfactor2-udp-parser, fangio) are separate. This app does not need them." },
    { kind: "preformatted", label: "LICENSING.md, bundled with this build", text: licensingText },
    { kind: "preformatted", label: "THIRD-PARTY-NOTICES.txt, bundled with this build", text: thirdPartyNoticesText },
  ],
};

export default topic;
