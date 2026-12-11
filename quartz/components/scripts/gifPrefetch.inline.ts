import {
  gifPrefetchConfig as config,
  initialGifCandidates,
  gifPrefetchAllowed,
  GifConnection,
  GifManifest,
  GifLayoutMetrics,
} from "../../util/gifPrefetch"
import { GifPrefetchQueue } from "./gifPrefetchQueue"
import { getPortfolioSection } from "../../util/portfolio"
import { readGifLayoutMetrics } from "./gifLayoutMetrics"

type Connection = EventTarget & GifConnection
const connection = (navigator as Navigator & { connection?: Connection }).connection
const rootPath = document.getElementById("quartz-body")?.dataset.gifPrefetchRoot
const siteRoot = new URL(`${rootPath ?? "."}/`, location.href)
const debug = new URLSearchParams(location.search).get("gifPrefetchDebug") === "1"
const ready =
  document.readyState === "complete"
    ? Promise.resolve()
    : new Promise<void>((resolve) =>
        window.addEventListener("load", () => resolve(), { once: true }),
      )
let manifestPromise: Promise<GifManifest> | undefined
let manifest: GifManifest = {}
let pagesByPath = new Map<string, { slug: string; blocks: GifManifest[string] }>()
let layoutMetrics: { width: number; value: GifLayoutMetrics } | undefined
let generation = 0
let resumeTimer: ReturnType<typeof setTimeout> | undefined
let startupTimer: ReturnType<typeof setTimeout> | undefined
let intentTimer: ReturnType<typeof setTimeout> | undefined
let idleCancel: (() => void) | undefined
let frame = 0
let observer: ResizeObserver | undefined
const queue = new GifPrefetchQueue(updateDebug)

function networkAllowed() {
  return gifPrefetchAllowed(navigator.onLine, connection)
}

function updateDebug() {
  if (!debug) return
  const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[]
  document.documentElement.dataset.gifPrefetch = JSON.stringify({
    ...queue.stats,
    allowed: networkAllowed(),
    network: {
      online: navigator.onLine,
      saveData: connection?.saveData,
      type: connection?.effectiveType,
      downlink: connection?.downlink,
    },
    hidden: document.hidden,
    page: document.body.dataset.slug,
    layout: layoutMetrics?.value,
    resources: resources
      .filter((entry) => /\.gif(?:[?#]|$)/i.test(entry.name))
      .slice(-40)
      .map((entry) => ({
        url: entry.name,
        transfer: entry.transferSize,
        encoded: entry.encodedBodySize,
        duration: Math.round(entry.duration),
        initiator: entry.initiatorType,
      })),
  })
}

async function getManifest() {
  manifestPromise ??= fetch(new URL("static/gif-prefetch.json", siteRoot), {
    // Revalidate the small manifest so an updated Markdown table changes the order.
    cache: "no-cache",
    priority: "low",
  })
    .then((response) => {
      if (!response.ok) throw new Error("GIF manifest unavailable")
      return response.json() as Promise<GifManifest>
    })
    .then((value) => {
      manifest = value
      pagesByPath = new Map(
        Object.entries(value).map(([slug, blocks]) => [pageURL(slug).pathname, { slug, blocks }]),
      )
      return value
    })
    .catch(() => {
      manifestPromise = undefined
      return {}
    })
  return manifestPromise
}

function pageURL(slug: string) {
  return new URL(slug === "index" ? "./" : slug.replace(/\/index$/, "/"), siteRoot)
}

function candidates(url: URL) {
  const entry = pagesByPath.get(url.pathname)
  if (!entry) return []
  const article = document.querySelector<HTMLElement>(".center article")
  const center = document.querySelector<HTMLElement>(".center")
  if (!center) return []
  const header =
    document.querySelector(".page-header > header")?.getBoundingClientRect().height ?? 0
  const width = article?.clientWidth ?? innerWidth
  if (!layoutMetrics || layoutMetrics.width !== width)
    layoutMetrics = { width, value: readGifLayoutMetrics(center) }
  const top =
    header +
    (Number.parseFloat(getComputedStyle(center).paddingTop) || 0) +
    layoutMetrics.value.breadcrumbHeight
  return initialGifCandidates(entry.blocks, {
    width,
    height: innerHeight,
    top,
    metrics: layoutMetrics.value,
  }).map((candidate) => ({ ...candidate, url: new URL(candidate.url, pageURL(entry.slug)).href }))
}

function currentPageImages() {
  return [...document.querySelectorAll<HTMLImageElement>(".center article img[data-gif-bytes]")]
}
function currentPageSources() {
  return new Set(currentPageImages().map((image) => image.src))
}
function rememberCurrentImages() {
  currentPageImages().forEach((image) => queue.rememberLoaded(image))
}

function visibleGifs() {
  const header =
    document.querySelector(".page-header > header")?.getBoundingClientRect().bottom ?? 0
  return currentPageImages().filter((image) => {
    const bounds = image.getBoundingClientRect()
    return bounds.width > 0 && bounds.top < innerHeight && bounds.bottom > header
  })
}

function currentPending() {
  let pending = false
  for (const image of visibleGifs()) {
    image.fetchPriority = "high"
    image.loading = "eager"
    if (image.complete && image.naturalWidth) queue.rememberLoaded(image)
    else if (!image.complete) pending = true
  }
  return pending
}

function scheduleResume() {
  clearTimeout(resumeTimer)
  resumeTimer = setTimeout(() => {
    if (!currentPending() && networkAllowed() && !document.hidden) queue.resume()
    updateDebug()
  }, config.navigationDelayMs)
}

function onLayout() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    rememberCurrentImages()
    if (currentPending()) queue.pause(currentPageSources())
    scheduleResume()
  })
}

function duringIdle(callback: () => void) {
  idleCancel?.()
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(callback, { timeout: 3000 })
    idleCancel = () => window.cancelIdleCallback(id)
  } else {
    const id = setTimeout(callback, 100)
    idleCancel = () => clearTimeout(id)
  }
}

async function warmPage(url: URL, priority: 1 | 2, expected: number) {
  await ready
  if (!networkAllowed() || document.hidden || expected !== generation) return
  await getManifest()
  if (expected !== generation) return
  const currentSources = new Set(
    [...document.querySelectorAll<HTMLImageElement>(".center article img")].map(
      (image) => image.src,
    ),
  )
  for (const candidate of candidates(url))
    if (!currentSources.has(candidate.url)) queue.enqueue(candidate, priority)
  scheduleResume()
}

function intentLink(target: EventTarget | null) {
  if (!(target instanceof Element)) return
  const link = target.closest<HTMLAnchorElement>(".explorer a[href], .portfolio-section[href]")
  if (!link || link.target === "_blank") return
  const url = new URL(link.href)
  if (url.origin !== location.origin || url.pathname === location.pathname || url.hash) return
  return { link, url }
}

function onIntent(event: Event) {
  const match = intentLink(event.target)
  if (!match) return
  if (
    event instanceof PointerEvent &&
    event.relatedTarget instanceof Node &&
    match.link.contains(event.relatedTarget)
  )
    return
  clearTimeout(intentTimer)
  const expected = generation
  intentTimer = setTimeout(() => {
    void warmPage(match.url, 1, expected)
  }, config.intentDelayMs)
}

function leaveIntent(event: Event) {
  const match = intentLink(event.target)
  if (
    match &&
    (!(event instanceof PointerEvent) ||
      !(event.relatedTarget instanceof Node) ||
      !match.link.contains(event.relatedTarget))
  )
    clearTimeout(intentTimer)
}

document.addEventListener("navstart", (event) => {
  rememberCurrentImages()
  generation++
  clearTimeout(resumeTimer)
  clearTimeout(startupTimer)
  clearTimeout(intentTimer)
  idleCancel?.()
  const keep = new Set(candidates(new URL(event.detail.url)).map((candidate) => candidate.url))
  queue.pause(keep)
  queue.clearQueued()
})

async function onNav() {
  const expected = ++generation
  clearTimeout(startupTimer)
  clearTimeout(intentTimer)
  idleCancel?.()
  layoutMetrics = undefined
  queue.pause(currentPageSources())
  queue.clearQueued()
  observer?.disconnect()
  const article = document.querySelector(".center article")
  if (article) {
    observer = new ResizeObserver(onLayout)
    observer.observe(article)
  }
  currentPending()
  rememberCurrentImages()
  updateDebug()
  await ready
  if (expected !== generation) return
  clearTimeout(resumeTimer)
  startupTimer = setTimeout(
    () =>
      duringIdle(async () => {
        if (expected !== generation || !networkAllowed() || document.hidden) return
        if (document.body.dataset.slug === "index") {
          await getManifest()
          if (expected !== generation) return
          // The build serializes pages in category/table order, independently of
          // when Explorer finishes fetching and rendering its own tree.
          const plan = Object.keys(manifest)
            .filter(getPortfolioSection)
            .flatMap((slug) => candidates(pageURL(slug)))
          queue.enqueueAll(plan, 2)
        }
        scheduleResume()
      }),
    config.startupDelayMs,
  )
}

document.addEventListener("nav", () => {
  void onNav()
})
document.addEventListener("pointerover", onIntent)
document.addEventListener("focusin", onIntent)
document.addEventListener("pointerout", leaveIntent)
document.addEventListener("focusout", leaveIntent)
document.addEventListener("load", onLayout, true)
document.addEventListener("error", onLayout, true)
window.addEventListener("scroll", onLayout, { passive: true })
window.addEventListener("resize", () => {
  queue.pause(currentPageSources())
  queue.clearQueued()
  void onNav()
})
document.addEventListener("visibilitychange", () => {
  if (document.hidden) queue.pause(currentPageSources())
  else void onNav()
})
connection?.addEventListener("change", () => {
  if (!networkAllowed()) {
    queue.pause()
    queue.clearQueued()
  } else void onNav()
})
window.addEventListener("offline", () => queue.pause())
window.addEventListener("online", () => {
  void onNav()
})
void onNav()
