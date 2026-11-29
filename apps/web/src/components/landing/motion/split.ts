import { gsap, SplitText } from "./gsap";
import { MASK_HIDDEN_PERCENT } from "./config";

export function revealLines(target: Element, vars: gsap.TweenVars): () => void {
  const scope = gsap.context(() => {});
  let split: SplitText | null = null;

  const finish = () => {
    split?.kill();
    split?.revert();
  };

  split = SplitText.create(target, {
    type: "lines",
    mask: "lines",
    linesClass: "ln-split-line",
    autoSplit: true,
    onSplit: (self: SplitText) => {
      let tween: gsap.core.Tween | undefined;
      scope.add(() => {
        tween = gsap.from(self.lines, {
          yPercent: MASK_HIDDEN_PERCENT,
          ...vars,
          onComplete: finish,
        });
      });
      return tween;
    },
  });

  return () => {
    scope.revert();
    finish();
  };
}
