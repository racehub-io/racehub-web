import { Buffer } from "node:buffer";
import { createSocket } from "node:dgram";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";

interface Packet {
  message: { data: number[] };
  parsed: {
    m_header: { m_packetId: number; m_sessionTime: number; m_sessionUID: string };
    m_lapData?: { m_currentLapTimeInMS: number }[];
  };
}

const headerSize = 29;
const sessionTimeOffset = 15;
const frameOffset = 19;
const overallFrameOffset = 23;
const currentLapTimeOffset = 4;
const lapRowSize = 57;
const frameStepMs = 110;

function advance(packet: Buffer, time: number, frame: number): Buffer {
  const next = Buffer.from(packet);
  next.writeFloatLE(time, sessionTimeOffset);
  next.writeUInt32LE(packet.readUInt32LE(frameOffset) + frame, frameOffset);
  next.writeUInt32LE(packet.readUInt32LE(overallFrameOffset) + frame, overallFrameOffset);
  return next;
}

export async function replay(year: 2024 | 2025, port: number, inputMode: "extended" | "recorded" = "extended"): Promise<void> {
  const input = await readFile(new URL(`../tests/recordings/${year}.json`, import.meta.url), "utf8");
  const packets: Packet[] = input.trim().split("\n").map(line => JSON.parse(line));
  const telemetry = packets.find(packet => packet.parsed.m_header.m_packetId === 6);
  if (!telemetry) throw new Error(`F1 ${year} fixture has no telemetry packet.`);
  const session = packets.filter(packet => packet.parsed.m_header.m_sessionUID === telemetry.parsed.m_header.m_sessionUID)
    .sort((left, right) => left.parsed.m_header.m_sessionTime - right.parsed.m_header.m_sessionTime);
  const laps = session.find(packet => packet.parsed.m_header.m_packetId === 2);
  const lapData = laps?.parsed.m_lapData;
  if (!laps || !lapData) throw new Error(`F1 ${year} fixture has no lap packet.`);
  const endTime = session.at(-1)!.parsed.m_header.m_sessionTime;
  const lapPacket = Buffer.from(laps.message.data);
  const telemetryPacket = Buffer.from(telemetry.message.data);
  const socket = createSocket("udp4");
  const send = (data: Buffer) => new Promise<void>((resolve, reject) => {
    socket.send(data, port, "127.0.0.1", error => error ? reject(error) : resolve());
  });

  try {
    if (inputMode === "recorded") {
      // Send metadata before the telemetry packet so the sampled recorder can include those values.
      for (const packet of session.filter(item => item.parsed.m_header.m_packetId !== 6)) {
        await send(Buffer.from(packet.message.data));
      }
      await send(telemetryPacket);
      return;
    }
    for (const packet of session) await send(Buffer.from(packet.message.data));
    // Advance the two clocks so the chart can plot a line from the recorded values.
    for (let frame = 1; frame <= 6; frame++) {
      const elapsed = frame * frameStepMs;
      const time = endTime + elapsed / 1000;
      const next = advance(lapPacket, time, frame);
      lapData.forEach((lap, index) => {
        const offset = headerSize + index * lapRowSize + currentLapTimeOffset;
        next.writeUInt32LE(lap.m_currentLapTimeInMS + elapsed, offset);
      });
      await send(next);
      await send(advance(telemetryPacket, time, frame));
    }
  } finally {
    socket.close();
  }
}
