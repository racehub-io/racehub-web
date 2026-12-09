import packageJson from "../../package.json" with { type: "json" };
import { sourceRef } from "../runtime.ts";

export { sourceRef };

export const appVersion: string = packageJson.version;

const repository = "https://github.com/racehub-io/racehub-web";

export function repoFileUrl(path: string): string {
  return `${repository}/blob/${sourceRef}/${encodeURI(path.replace(/^\/+/, ""))}`;
}

export interface ModuleLink {
  id: "racehub-web" | "racehub-rust" | "f1-telemetry-client" | "racehub-iracing-udp" | "rfactor2-udp-broadcaster";
  url: string;
  role: string;
  platform: string;
}

export const moduleLinks: readonly ModuleLink[] = [
  { id: "racehub-web", url: repository, role: "Local analyser, browser library and recorder control", platform: "Browser and Node.js" },
  { id: "racehub-rust", url: "https://github.com/racehub-io/racehub-rust", role: "Native UDP capture, raw recovery and Parquet output", platform: "Rust release binary" },
  { id: "f1-telemetry-client", url: "https://github.com/racehub-io/f1-telemetry-client", role: "F1 JavaScript parser for Sampled JSON", platform: "Node.js" },
  { id: "racehub-iracing-udp", url: "https://github.com/racehub-io/racehub-iracing-udp", role: "iRacing bridge", platform: "Windows" },
  { id: "rfactor2-udp-broadcaster", url: "https://github.com/racehub-io/rfactor2-udp-broadcaster", role: "rFactor 2 telemetry and scoring plug-in", platform: "Windows" },
];
