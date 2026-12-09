import React, { useEffect } from "react";
import { connectRecorder } from "./recorderStore";

export function RecorderProvider({ children }: { children: React.ReactNode }): JSX.Element {
  useEffect(() => connectRecorder(), []);
  return <>{children}</>;
}
