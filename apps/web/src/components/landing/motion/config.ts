export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const PIN_MIN_HEIGHT = 620;
export const PIN_OK = `(min-width: 861px) and (min-height: ${PIN_MIN_HEIGHT}px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)`;
export const FLOW_OK = `(max-width: 860.98px) and (prefers-reduced-motion: no-preference) and (scripting: enabled), (min-width: 861px) and (max-height: ${PIN_MIN_HEIGHT - 0.02}px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)`;
export const POINTER_FINE = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

export const EASE_OUT = "power3.out";
export const EASE_SETTLE = "expo.out";
export const PIN_SCRUB = true;
export const FLOW_SCRUB_SECONDS = 0.5;
export const REVEAL_START = "top 86%";
export const MASK_HIDDEN_PERCENT = 130;

export const HOW_PRIORITY = 30;
export const NODES_PRIORITY = 20;
export const GUARD_PRIORITY = 10;
