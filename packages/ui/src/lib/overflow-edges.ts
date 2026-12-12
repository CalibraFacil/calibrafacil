/**
 * Marks a horizontal scroller with `data-overflow-start` / `data-overflow-end`
 * while its content continues past that edge (the stylesheet fades that edge,
 * and a pinned table column draws its end hairline once something scrolled
 * under it). The attributes come from scroll measurements, updated on scroll
 * and on resize of the scroller or its content.
 *
 * Use it from a ref callback (React runs the returned cleanup on detach). The
 * attributes are set on the node rather than held in React state: overflow is
 * a layout fact only the DOM knows, and state would re-render the whole table
 * or list on every scroll.
 *
 * `onUpdate` runs after each measurement with whether the node overflows
 * either way (a table also makes itself focusable then).
 */
export function observeOverflowEdges(
  node: HTMLElement,
  onUpdate?: (overflowing: { x: boolean; y: boolean }) => void,
): () => void {
  const update = () => {
    const max = node.scrollWidth - node.clientWidth;
    // Negative in a right-to-left scroller.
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
