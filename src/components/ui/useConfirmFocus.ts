import { RefObject, useEffect, useRef, useState } from "react";

export function useConfirmFocus(returnFocusRef?: RefObject<HTMLElement | null>) {
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);
  const returnFocus = () => {
    requestAnimationFrame(() => {
      const target = returnFocusRef?.current ?? (opener?.isConnected ? opener : null);
      target?.focus();
    });
  };
  return { cancelRef, returnFocus };
}
