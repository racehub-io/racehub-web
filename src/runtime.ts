export const browserOnly = import.meta.env?.MODE === "pages";
export const sourceRef: string = import.meta.env?.VITE_RACEHUB_SOURCE_REF || "telemetry/local-platform";
export const sourceCodeUrl = `https://github.com/racehub-io/racehub-web/tree/${sourceRef}`;
