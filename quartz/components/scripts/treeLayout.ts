const svgNamespace = "http://www.w3.org/2000/svg"

export function createTreeLayer(className: string, activeClassName: string) {
  const svg = document.createElementNS(svgNamespace, "svg")
  svg.classList.add(className)
  svg.setAttribute("aria-hidden", "true")
  svg.setAttribute("focusable", "false")
  const base = document.createElementNS(svgNamespace, "path")
  const active = document.createElementNS(svgNamespace, "path")
  active.classList.add(activeClassName)
  svg.append(base, active)
  return { svg, base, active }
}

export function treePixelGrid() {
  const ratio = window.devicePixelRatio || 1
  const pixels = Math.max(1, Math.round(ratio))
  return {
    thickness: pixels / ratio,
    snap: (value: number) => (Math.round(value * ratio - pixels / 2) + pixels / 2) / ratio,
  }
}

// Share resize/font handling and cancel pending work when Quartz leaves the page.
export function observeTreeLayout(elements: Iterable<Element>, draw: () => void) {
  let frame = 0
  let disposed = false
  function schedule() {
    if (!disposed && !frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        draw()
      })
  }
  const observer = new ResizeObserver(schedule)
  for (const element of elements) observer.observe(element)
  window.addEventListener("resize", schedule)
  document.fonts.ready.then(schedule)
  schedule()
  window.addCleanup(() => {
    disposed = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener("resize", schedule)
  })
  return schedule
}
