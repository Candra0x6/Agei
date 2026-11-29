export type Teardown = () => void;

export function armed(section: HTMLElement, build: () => Teardown | null): Teardown {
  try {
    const teardown = build();
    if (teardown) {
      delete section.dataset.motion;
      return teardown;
    }
  } catch {
    // fall through to the static layout
  }
  section.dataset.motion = "off";
  return () => {
    delete section.dataset.motion;
  };
}
