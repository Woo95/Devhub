import { gifPrefetchConfig as config, GifCandidate } from "../../util/gifPrefetch"

type Priority = 1 | 2
interface Task extends GifCandidate {
  priority: Priority
  state: "pending" | "queued" | "loading" | "complete" | "failed"
  attempts: number
  retryAt: number
  image?: HTMLImageElement
}

// Detached Images share the browser's image request/cache with the visible <img>.
// Keep successful Images alive: large GIFs may not survive in the HTTP cache alone.
// Frame decoding stays with the browser; no Blob copies or frame buffers are created.
export class GifPrefetchQueue {
  private tasks = new Map<string, Task>()
  private paused = true
  private active = 0
  private requestedBytes = 0
  private backgroundRequestedBytes = 0
  private started = 0
  private finished = 0
  private aborted = 0
  private retryTimer: ReturnType<typeof setTimeout> | undefined

  constructor(private changed: () => void = () => {}) {}

  enqueue(candidate: GifCandidate, priority: Priority) {
    this.enqueueAll([candidate], priority)
  }

  enqueueAll(candidates: Iterable<GifCandidate>, priority: Priority) {
    for (const candidate of candidates) this.register(candidate, priority)
    this.refill()
    this.changed()
    this.pump()
  }

  private register(candidate: GifCandidate, priority: Priority) {
    const existing = this.tasks.get(candidate.url)
    if (existing) {
      existing.priority = Math.min(existing.priority, priority) as Priority
      // A new navigation/intent can retry a previously exhausted request.
      if (existing.state === "failed") {
        existing.state = "pending"
        existing.attempts = 0
        existing.retryAt = 0
      }
    } else {
      if (!Number.isFinite(candidate.bytes) || candidate.bytes <= 0) return
      this.tasks.set(candidate.url, {
        ...candidate,
        priority,
        state: "pending",
        attempts: 0,
        retryAt: 0,
      })
    }
  }

  rememberLoaded(image: HTMLImageElement) {
    if (!image.complete || !image.naturalWidth) return
    const url = image.currentSrc || image.src
    const task = this.tasks.get(url)
    if (task?.state === "loading" || (task?.state === "complete" && task.image)) return
    // Pin a separate Image, not the document node and its detached ancestor DOM.
    const pin = new Image()
    pin.decoding = "async"
    pin.src = url
    this.tasks.set(url, {
      url,
      bytes: Number(image.dataset.gifBytes) || 0,
      priority: task?.priority ?? 1,
      state: "complete",
      attempts: task?.attempts ?? 0,
      retryAt: 0,
      image: pin,
    })
    this.refill()
  }

  pause(keep = new Set<string>()) {
    this.paused = true
    clearTimeout(this.retryTimer)
    for (const task of this.tasks.values()) {
      if (task.state !== "loading" || keep.has(task.url)) continue
      task.image!.onload = task.image!.onerror = null
      task.image!.removeAttribute("src")
      task.image = undefined
      // A cancelled request may be queued again when the user returns Home.
      this.tasks.delete(task.url)
      this.active--
      this.aborted++
    }
    this.refill()
    this.changed()
  }

  resume() {
    this.paused = false
    this.pump()
  }

  clearQueued() {
    for (const [url, task] of this.tasks)
      if (task.state === "queued" || task.state === "pending") this.tasks.delete(url)
    clearTimeout(this.retryTimer)
  }

  get stats() {
    return {
      queued: [...this.tasks.values()].filter((task) => task.state === "queued").length,
      pending: [...this.tasks.values()].filter((task) => task.state === "pending").length,
      active: this.active,
      started: this.started,
      finished: this.finished,
      aborted: this.aborted,
      requestedBytes: this.requestedBytes,
      backgroundBytes: this.backgroundRequestedBytes,
    }
  }

  private refill() {
    const now = Date.now()
    const waiting = [...this.tasks.values()].filter(
      (task) => task.state === "queued" || task.state === "pending",
    )
    for (const task of waiting) task.state = "pending"
    let ready = 0
    // Stable Map order within each priority avoids repeatedly sorting the full plan.
    for (const priority of [1, 2] as const) {
      for (const task of waiting) {
        if (task.priority === priority && task.retryAt <= now && ready < config.maxQueue) {
          task.state = "queued"
          ready++
        }
      }
    }
  }

  private pump() {
    clearTimeout(this.retryTimer)
    this.refill()
    if (this.paused || this.active >= config.maxConcurrent) return
    let task: Task | undefined
    for (const candidate of this.tasks.values()) {
      if (candidate.state !== "queued") continue
      if (!task || candidate.priority < task.priority) task = candidate
      if (task.priority === 1) break
    }
    if (!task) {
      const retryAt = Math.min(
        ...[...this.tasks.values()]
          .filter((entry) => entry.state === "pending")
          .map((entry) => entry.retryAt),
      )
      if (Number.isFinite(retryAt))
        this.retryTimer = setTimeout(() => this.pump(), Math.max(0, retryAt - Date.now()))
      this.changed()
      return
    }
    this.active++
    this.started++
    this.requestedBytes += task.bytes
    if (task.priority === 2) this.backgroundRequestedBytes += task.bytes
    task.state = "loading"
    task.attempts++
    const image = new Image()
    task.image = image
    image.decoding = "async"
    image.fetchPriority = "low"
    const settle = (ok: boolean) => {
      image.onload = image.onerror = null
      if (!ok) task.image = undefined
      task.state = ok ? "complete" : task.attempts < config.maxAttempts ? "pending" : "failed"
      if (!ok) task.retryAt = Date.now() + config.retryDelayMs * 2 ** (task.attempts - 1)
      this.active--
      if (ok) this.finished++
      this.changed()
      this.pump()
    }
    image.onload = () => settle(true)
    image.onerror = () => settle(false)
    image.src = task.url
    this.changed()
  }
}
