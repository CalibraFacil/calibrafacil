export function observeOverflowEdges(
  node: HTMLElement,
  onUpdate?: (overflowing: { x: boolean; y: boolean }) => void,
): () => void {
  const update = () => {
    const max = node.scrollWidth - node.clientWidth;
    const start = Math.abs(node.scrollLeft);
    const x = max > 1;
    node.toggleAttribute("data-overflow-start", x && start > 1);
    node.toggleAttribute("data-overflow-end", x && start < max - 1);
    onUpdate?.({ x, y: node.scrollHeight > node.clientHeight + 1 });
  };
  update();
  node.addEventListener("scroll", update, { passive: true });
  const observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
  observer?.observe(node);
  if (node.firstElementChild) observer?.observe(node.firstElementChild);
  return () => {
    node.removeEventListener("scroll", update);
    observer?.disconnect();
  };
}
