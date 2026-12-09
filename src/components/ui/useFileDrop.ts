import { DragEvent, useRef, useState } from "react";
import { useLatest } from "./useLatest";

export interface FileDropHandlers {
  onDragEnter(event: DragEvent<HTMLElement>): void;
  onDragOver(event: DragEvent<HTMLElement>): void;
  onDragLeave(event: DragEvent<HTMLElement>): void;
  onDrop(event: DragEvent<HTMLElement>): void;
}

function carriesFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes("Files");
}

export function useFileDrop(onFiles: (files: File[]) => void, enabled: boolean): { over: boolean; handlers: FileDropHandlers } {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const handler = useLatest(onFiles);
  const handlers: FileDropHandlers = {
    onDragEnter(event) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current += 1;
      if (enabled) setOver(true);
    },
    onDragOver(event) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = enabled ? "copy" : "none";
    },
    onDragLeave(event) {
      if (!carriesFiles(event)) return;
      event.stopPropagation();
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    },
    onDrop(event) {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current = 0;
      setOver(false);
      const files = Array.from(event.dataTransfer.files);
      if (enabled && files.length) handler.current(files);
    },
  };
  return { over: enabled && over, handlers };
}
