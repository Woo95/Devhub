import { createTreeLayer, treePixelGrid, observeTreeLayout } from "./treeLayout"

// Each group gets one continuous stem ending at its last direct child.
export function installTocTreeLines(toc: HTMLElement) {
  const tree = toc.querySelector<HTMLElement>(".toc-tree")!
  const items = [...tree.querySelectorAll<HTMLElement>(".toc-item")]
  const { svg, base, active } = createTreeLayer("toc-connectors", "toc-active-path")
  tree.prepend(svg)

  function draw() {
    const bounds = tree.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const { snap, thickness } = treePixelGrid()
    const selected = tree.querySelector(".toc-link[aria-current='location']")
    const baseParts: string[] = []
    const activeParts: string[] = []
    for (const item of items) {
      const children = item.querySelector<HTMLElement>(":scope > .toc-children")
      if (!children || !children.getClientRects().length) continue
      const parentIcon = item
        .querySelector(":scope > .toc-row .toc-item-icon svg")!
        .getBoundingClientRect()
      const x = snap(parentIcon.left + parentIcon.width / 2) - bounds.left
      const start = snap(parentIcon.bottom + 1) - bounds.top
      const rows = [...children.children].map((child) => {
        const icon = child
          .querySelector(":scope > .toc-row .toc-item-icon svg")!
          .getBoundingClientRect()
        return {
          y: snap(icon.top + icon.height / 2) - bounds.top,
          end: snap(icon.left - 4) - bounds.left,
          selected: selected !== null && child.contains(selected),
        }
      })
      if (!rows.length) continue
      baseParts.push(`M ${x} ${start} V ${rows.at(-1)!.y}`)
      for (const row of rows) baseParts.push(`M ${x} ${row.y} H ${row.end}`)
      const route = rows.find((row) => row.selected)
      if (route) activeParts.push(`M ${x} ${start} V ${route.y} H ${route.end}`)
    }
    svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`)
    svg.style.strokeWidth = `${thickness}px`
    base.setAttribute("d", baseParts.join(" "))
    active.setAttribute("d", activeParts.join(" "))
  }
  return observeTreeLayout([tree, ...items.map((item) => item.querySelector(".toc-row")!)], draw)
}
