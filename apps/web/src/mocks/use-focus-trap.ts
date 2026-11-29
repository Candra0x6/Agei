import { type RefObject, useEffect } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  options: { onEscape?: () => void; restoreTo?: RefObject<HTMLElement | null> } = {},
): void {
  const { onEscape, restoreTo } = options;
  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) {
      return;
    }
    const restoreTarget = restoreTo?.current;
    const first = container.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onEscape?.();
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
      const head = items[0];
      const tail = items[items.length - 1];
      if (!head || !tail) {
        return;
      }
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      } else if (!container.contains(document.activeElement)) {
        event.preventDefault();
        head.focus();
      }
    };
    document.addEventListener("keydown", handler, true);
    return () => {
      document.removeEventListener("keydown", handler, true);
      restoreTarget?.focus();
    };
  }, [active, containerRef, onEscape, restoreTo]);
}
