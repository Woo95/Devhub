import { installTocTreeLines } from "./tocTree"

function setupToc(toc: HTMLElement) {
  if (!toc.querySelector(".toc-tree")) return
  const links = [...toc.querySelectorAll<HTMLAnchorElement>(".toc-link")]
  const targets = links.flatMap((link) => {
    const heading = document.getElementById(link.dataset.for!)
    return heading ? [{ link, heading }] : []
  })
  const redraw = installTocTreeLines(toc)
  let current: HTMLAnchorElement | undefined
  let frame = 0
  let disposed = false

  function setActive(link: HTMLAnchorElement) {
    if (current === link) return
    current?.removeAttribute("aria-current")
    current = link
    current.setAttribute("aria-current", "location")
    redraw()
  }

  function updateReadingPosition() {
    frame = 0
    if (!targets.length) return
    const offset = Math.min(120, window.innerHeight * 0.2)
    let target = targets[0]
    for (const entry of targets) {
      if (entry.heading.getBoundingClientRect().top <= offset) target = entry
    }
    const pageHeight = document.documentElement.scrollHeight
    if (pageHeight > window.innerHeight && window.scrollY + window.innerHeight >= pageHeight - 2) {
      target = targets.at(-1)!
    }
    setActive(target.link)
  }

  function scheduleReadingPosition() {
    if (!disposed && !frame) frame = requestAnimationFrame(updateReadingPosition)
  }

  function onClick(event: MouseEvent) {
    const target = event.target
    if (!(target instanceof Element)) return
    const link = target.closest<HTMLAnchorElement>(".toc-link")
    if (link) setActive(link)
  }

  toc.addEventListener("click", onClick)
  window.addEventListener("scroll", scheduleReadingPosition, { passive: true })
  window.addEventListener("resize", scheduleReadingPosition)
  scheduleReadingPosition()
  document.fonts.ready.then(scheduleReadingPosition)
  window.addCleanup(() => {
    disposed = true
    cancelAnimationFrame(frame)
    toc.removeEventListener("click", onClick)
    window.removeEventListener("scroll", scheduleReadingPosition)
    window.removeEventListener("resize", scheduleReadingPosition)
  })
}

document.addEventListener("nav", () => {
  document.querySelectorAll<HTMLElement>(".toc").forEach(setupToc)
})
