// A CSS appear animation plays again every time its element is put back in
// the page, for example when its widget is picked up and dropped while
// dragging. Once it has played, switch it off for good on that element.
export function appearOnce(element: HTMLElement) {
  const done = (event: AnimationEvent) => {
    if (event.target !== element) return;
    element.removeEventListener("animationend", done);
    element.style.animation = "none";
  };
  element.addEventListener("animationend", done);
}
