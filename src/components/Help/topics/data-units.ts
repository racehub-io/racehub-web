import { repoFileUrl } from "../../../app/buildInfo.ts";
import type { HelpTopic } from "../helpTypes";

const topic: HelpTopic = {
  id: "data-units",
  title: "Data and units",
  summary: "RaceHub keeps each value with its unit, its source time and its driver. It never fills a missing value.",
  blocks: [
    {
      kind: "table",
      caption: "Canonical units",
      head: ["Channel", "Unit", "Notes"],
      rows: [
        ["sessionTime", "s", "The source clock. It is not the browser arrival time."],
        ["lap_time, last_lap_time, sector times", "ms", "Charts and delta show seconds."],
        ["lap_distance", "m", "Used for distance charts and delta."],
        ["world_x, world_y, world_z", "m", "The source coordinate frame. Used for the track map."],
        ["speed", "km/h", "Adapters convert known m/s fields."],
        ["throttle, brake", "0 to 1", "Charts show percent."],
        ["steer", "-1 to 1", "Normalized steering, when the source supports it."],
        ["steer_angle", "degrees", "Kept apart when the steering range is unknown, as for iRacing."],
        ["engine_rpm", "rpm", "Only when the source sends it."],
        ["Fuel", "kg for F1, litres for rFactor 2", "Do not compare the two directly."],
        ["Clutch", "percent for F1, 0 to 1 for iRacing and rFactor 2", "Source units are kept."],
      ],
    },
    { kind: "paragraph", text: "Other channels keep their documented source units. Check the source before you compare tyre, temperature, force or suspension values." },
    {
      kind: "list",
      items: [
        "Zero is a value. A recorded 0 shows as a number, such as 0.0, or as gear N.",
        "Missing stays missing. RaceHub shows Not received. It never replaces a missing value with zero or a made-up value.",
        "RaceHub does not fill gaps. A line between two samples does not prove that the source measured the points between them.",
        "Each packet family keeps its own source time. A carried lap value is the latest known state, not a new measurement.",
        "Display point reduction keeps recorded extremes. It never changes the source files or exports.",
        "Large source IDs, such as the F1 session UID, stay exact as text.",
      ],
    },
    { kind: "paragraph", text: "Delta to reference (s): the elapsed time of a lap minus the elapsed time of the reference lap, at the same lap distance." },
    {
      kind: "list",
      items: [
        "Above 0: slower than the reference at this point.",
        "Delta needs two laps with shared measured distance. It uses only the distance that both laps cover.",
        "Delta does not stretch lap ends and does not extrapolate past the recorded coverage.",
        "A lap reset or a reverse segment breaks the valid range.",
        "iRacing lap distance is derived from the lap distance fraction and the track length that the bridge sends.",
      ],
    },
    {
      kind: "list",
      items: [
        "The track map needs recorded world coordinates. It shows the recorded path, not surveyed track geometry.",
        "iRacing sends no world coordinates, so iRacing sessions have no map.",
        "A lap with only one recorded point has no path to draw.",
      ],
    },
    { kind: "links", items: [{ label: "Data and units guide", href: repoFileUrl("docs/wiki/Data-and-Units.md") }] },
  ],
};

export default topic;
