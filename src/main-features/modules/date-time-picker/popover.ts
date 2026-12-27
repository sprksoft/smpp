const MARGIN = 8;
const GAP = 6;

export type Popover = {
  readonly isOpen: boolean;
  open: (content: HTMLElement) => void;
  close: () => void;
};

export function createPopover(
  host: HTMLElement,
  label: string,
  onClose: () => void
): Popover {
  let element: HTMLElement | null = null;

  function position() {
    if (!element) return;
    const anchor = host.getBoundingClientRect();
    const visible = anchor.bottom > 0 && anchor.top < window.innerHeight;
    if (!host.isConnected || !visible) {
      close();
      return;
    }
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const opensUp =
      below + height > window.innerHeight - MARGIN && above >= MARGIN;
    const maxLeft = window.innerWidth - width - MARGIN;
    const maxTop = window.innerHeight - height - MARGIN;
    const left = Math.max(MARGIN, Math.min(anchor.left, maxLeft));
    const top = opensUp ? above : Math.max(MARGIN, Math.min(below, maxTop));
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
    element.classList.toggle("opens-up", opensUp);
  }

  function onPointerDown(event: PointerEvent) {
    if (!event.composedPath().includes(host)) close();
  }

  function onFocusOut(event: FocusEvent) {
    const target = event.relatedTarget;
    if (target instanceof Node && !host.contains(target)) close();
  }

  function close() {
    if (!element) return;
    const closing = element;
    element = null;
    document.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("scroll", position, true);
    window.removeEventListener("resize", position);
    host.removeEventListener("focusout", onFocusOut);
    closing.remove();
    onClose();
  }

  return {
    get isOpen() {
      return element !== null;
    },
    open(content) {
      if (element) return;
      element = document.createElement("div");
      element.className = "smpp-picker";
      element.setAttribute("role", "dialog");
      element.setAttribute("aria-label", label);
      element.appendChild(content);
      host.appendChild(element);
      if (typeof element.showPopover === "function") {
        element.popover = "manual";
        element.showPopover();
      }
      position();
      document.addEventListener("pointerdown", onPointerDown, true);
      window.addEventListener("scroll", position, true);
      window.addEventListener("resize", position);
      host.addEventListener("focusout", onFocusOut);
    },
    close,
  };
}
