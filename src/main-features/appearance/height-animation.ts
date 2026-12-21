// Smoothly resizes a container when its content changes, with the same feel
// as the quick settings theme selector opening.
//
// Usage: first prepare everything the new content needs (API calls, building
// elements), then swap it in inside `update`. The final height is measured
// right after `update` runs, so the animation always ends on the real size.
//
//   const cards = await buildCards();
//   animateHeight(container, () => container.replaceChildren(...cards));

// Same springy curve as the quick settings theme options (theme-option-render),
// it overshoots the final height a little and settles back.
const HEIGHT_ANIMATION: KeyframeAnimationOptions = {
  duration: 400,
  easing: "cubic-bezier(0,.87,0,1.11)",
};

type RunningAnimation = { animation: Animation; overflow: string };
const runningAnimations = new WeakMap<HTMLElement, RunningAnimation>();

export function animationsEnabled(): boolean {
  return document.body.classList.contains("enableAnimations");
}

function stopHeightAnimation(element: HTMLElement) {
  const running = runningAnimations.get(element);
  if (!running) return;
  runningAnimations.delete(element);
  running.animation.cancel();
  element.style.overflow = running.overflow;
}

// The used height, as `height` expects it (respects box-sizing, ignores
// transforms like the hover scale on cards, and includes a running animation).
function getHeight(element: HTMLElement): number {
  return parseFloat(getComputedStyle(element).height) || 0;
}

/**
 * Runs `update` (a synchronous DOM change inside `element`) and animates
 * `element` from its current height to its new height. Calling it again while
 * an animation runs continues from the current, mid-animation height.
 */
export function animateHeight(element: HTMLElement, update: () => void) {
  if (
    !animationsEnabled() ||
    !element.isConnected ||
    element.getClientRects().length === 0
  ) {
    stopHeightAnimation(element);
    update();
    return;
  }

  const from = getHeight(element);
  stopHeightAnimation(element);
  update();
  const to = getHeight(element);
  if (Math.abs(to - from) < 1) return;

  const overflow = element.style.overflow;
  element.style.overflow = "hidden";
  const animation = element.animate(
    [{ height: `${from}px` }, { height: `${to}px` }],
    HEIGHT_ANIMATION
  );
  runningAnimations.set(element, { animation, overflow });
  animation.addEventListener("finish", () => {
    if (runningAnimations.get(element)?.animation !== animation) return;
    runningAnimations.delete(element);
    element.style.overflow = overflow;
  });
}
