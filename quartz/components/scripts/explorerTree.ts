import { createTreeLayer, treePixelGrid, observeTreeLayout } from "./treeLayout"

// A list owns one continuous trunk, rather than joining separate row-sized stems.
export function installExplorerTreeLines(explorer: HTMLElement) {
  const branches = [...explorer.querySelectorAll<HTMLElement>(".folder-outer")].map((outer) => {
    const { svg, base, active } = createTreeLayer("explorer-tree-lines", "explorer-tree-active")
    outer.append(svg)
    return { outer, svg, base, active }
  })

  function draw() {
    const { snap, thickness } = treePixelGrid()
    const selected = explorer.querySelector("a.active")
    const drawings = branches.map(({ outer }) => {
      const bounds = outer.getBoundingClientRect()
      if (!outer.classList.contains("open") || bounds.height === 0 || bounds.width === 0)
        return null
      const parent = outer.previousElementSibling!
      const toggle = parent.querySelector(".folder-icon")!.getBoundingClientRect()
      const children = [...outer.querySelectorAll<HTMLElement>(":scope > .content > li")]
      const rows = children.map((li) => {
        const row = li.querySelector<HTMLElement>(":scope > a, :scope > .folder-container")!
        const icon = row
          .querySelector(".folder-icon, .explorer-item-icon svg")!
          .getBoundingClientRect()
        return {
          y: snap(icon.top + icon.height / 2) - bounds.top,
          end: snap(icon.left - 4) - bounds.left,
          selected: selected !== null && li.contains(selected),
        }
      })
      if (rows.length === 0) return null
      const x = snap(toggle.left + toggle.width / 2) - bounds.left
      // Leave a small gap below the disclosure arrow instead of drawing through it.
      const start = snap(toggle.bottom + 1) - bounds.top
      const selectedRow = rows.find((row) => row.selected)
      return {
        width: bounds.width,
        height: bounds.height,
        base:
          `M ${x} ${start} V ${rows.at(-1)!.y} ` +
          rows.map((row) => `M ${x} ${row.y} H ${row.end}`).join(" "),
        active: selectedRow ? `M ${x} ${start} V ${selectedRow.y} H ${selectedRow.end}` : "",
      }
    })
    branches.forEach(({ svg, base, active }, index) => {
      const drawing = drawings[index]
      base.setAttribute("d", drawing?.base ?? "")
      active.setAttribute("d", drawing?.active ?? "")
      if (drawing) svg.setAttribute("viewBox", `0 0 ${drawing.width} ${drawing.height}`)
      svg.style.strokeWidth = `${thickness}px`
    })
  }
  observeTreeLayout(
    explorer.querySelectorAll(
      ".explorer-content, .folder-outer, .folder-container, .explorer-ul li > a",
    ),
    draw,
  )
}
