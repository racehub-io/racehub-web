import { RefObject, useId, useRef } from "react";
import { useEscapeLayer } from "./useEscapeLayer";
import { useFocusTrap } from "./useFocusTrap";

export interface ModalLayerOptions {
  open: boolean;
  modal: boolean;
  onClose(): void;
  initialFocus?: RefObject<HTMLElement | null>;
}

export function useModalLayer({ open, modal, onClose, initialFocus }: ModalLayerOptions) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(dialogRef, open, { modal, initialFocus });
  useEscapeLayer(open, onClose);
  return { dialogRef, titleId };
}
