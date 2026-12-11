import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it } from "node:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { Root, Element } from "hast"
import type { FullSlug } from "./path"
import type { BuildCtx } from "./ctx"
import type { QuartzPluginData } from "../plugins/vfile"
import { GifPrefetchQueue } from "../components/scripts/gifPrefetchQueue"
import { annotateGifImages, sizedImage } from "./gifMedia"
import { createGifManifest } from "./gifManifest"
import { getPortfolioFileOrder, getPortfolioReadingOrder } from "./portfolioNavigation"
import { portfolioSections } from "./portfolio"
import { gifPrefetchConfig, initialGifCandidates, type GifLayoutMetrics } from "./gifPrefetch"

class ImageRequest {
  static requests: ImageRequest[] = []
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  decoding = ""
  fetchPriority = ""
  url = ""
  cancelled = false
  set src(url: string) {
    this.url = url
    ImageRequest.requests.push(this)
  }
  removeAttribute() {
    this.cancelled = true
  }
  succeed() {
    this.onload?.()
  }
  fail() {
    this.onerror?.()
  }
}
const originalImage = globalThis.Image

describe("GIF prefetch queue", () => {
  beforeEach(() => {
    ImageRequest.requests = []
    globalThis.Image = ImageRequest as unknown as typeof Image
  })
  afterEach(() => {
    globalThis.Image = originalImage
  })
  it("refills the bounded queue without dropping later pages", () => {
    const queue = new GifPrefetchQueue()
    for (let index = 0; index < 60; index++)
      queue.enqueue({ url: `page-${index}`, bytes: 70000000 }, 2)
    assert.equal(queue.stats.queued, gifPrefetchConfig.maxQueue)
    assert.equal(queue.stats.pending, 60 - gifPrefetchConfig.maxQueue)
    queue.resume()
    while (queue.stats.active) {
      assert.equal(queue.stats.active, 1)
      ImageRequest.requests.at(-1)!.succeed()
    }
    assert.equal(queue.stats.finished, 60)
    assert.deepEqual(
      ImageRequest.requests.map((image) => image.url),
      Array.from({ length: 60 }, (_, i) => `page-${i}`),
    )
  })
  it("prioritizes intent while retaining every displaced background page", () => {
    const queue = new GifPrefetchQueue()
    for (let i = 0; i < 30; i++) queue.enqueue({ url: `background-${i}`, bytes: 1 }, 2)
    queue.enqueue({ url: "intent", bytes: 500000000 }, 1)
    queue.resume()
    assert.equal(ImageRequest.requests[0].url, "intent")
    while (queue.stats.active) ImageRequest.requests.at(-1)!.succeed()
    assert.equal(queue.stats.finished, 31)
  })
  it("deduplicates active and successfully pinned requests", () => {
    const queue = new GifPrefetchQueue()
    queue.enqueue({ url: "same", bytes: 1 }, 2)
    queue.resume()
    queue.enqueue({ url: "same", bytes: 1 }, 1)
    ImageRequest.requests[0].succeed()
    queue.enqueue({ url: "same", bytes: 1 }, 2)
    assert.equal(ImageRequest.requests.length, 1)
  })
  it("retries transient failures with backoff and allows a new intent after exhaustion", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] })
    const queue = new GifPrefetchQueue()
    queue.enqueue({ url: "retry", bytes: 1 }, 2)
    queue.resume()
    ImageRequest.requests.at(-1)!.fail()
    t.mock.timers.tick(999)
    assert.equal(ImageRequest.requests.length, 1)
    t.mock.timers.tick(1)
    assert.equal(ImageRequest.requests.length, 2)
    ImageRequest.requests.at(-1)!.fail()
    t.mock.timers.tick(2000)
    assert.equal(ImageRequest.requests.length, 3)
    ImageRequest.requests.at(-1)!.fail()
    t.mock.timers.tick(10000)
    assert.equal(ImageRequest.requests.length, 3)
    queue.enqueue({ url: "retry", bytes: 1 }, 1)
    assert.equal(ImageRequest.requests.length, 4)
    ImageRequest.requests.at(-1)!.succeed()
  })
  it("keeps a destination GIF downloading even when it is below the viewport", () => {
    const queue = new GifPrefetchQueue()
    queue.enqueue({ url: "destination-first", bytes: 70000000 }, 2)
    queue.resume()
    queue.pause(new Set(["destination-first"]))
    queue.clearQueued()
    queue.pause(new Set(["destination-first", "destination-later"]))
    assert.equal(queue.stats.active, 1)
    assert.equal(queue.stats.aborted, 0)
    assert.equal(ImageRequest.requests[0].cancelled, false)
    ImageRequest.requests[0].succeed()
  })
  it("pins naturally loaded images without retaining their document DOM", () => {
    const queue = new GifPrefetchQueue()
    const image = {
      src: "native.gif",
      currentSrc: "native.gif",
      complete: true,
      naturalWidth: 1110,
      dataset: { gifBytes: "70000000" },
    } as unknown as HTMLImageElement
    queue.rememberLoaded(image)
    queue.rememberLoaded(image)
    queue.enqueue({ url: "native.gif", bytes: 70000000 }, 2)
    queue.resume()
    assert.equal(ImageRequest.requests.length, 1)
    assert.equal(ImageRequest.requests[0].url, "native.gif")
    assert.equal(queue.stats.started, 0)
  })
  it("can enqueue a cancelled download again", () => {
    const queue = new GifPrefetchQueue()
    queue.enqueue({ url: "cancelled", bytes: 1 }, 2)
    queue.resume()
    queue.pause()
    queue.enqueue({ url: "cancelled", bytes: 1 }, 2)
    queue.resume()
    assert.equal(ImageRequest.requests.length, 2)
    ImageRequest.requests[1].succeed()
  })
})

const metrics: GifLayoutMetrics = {
  text: Object.fromEntries(
    ["p", "li", "pre", "h1", "h2", "h3"].map((tag) => [
      tag,
      {
        fontSize: 10,
        lineHeight: 20,
        marginTop: 0,
        marginBottom: 0,
        paddingTop: 0,
        paddingBottom: 0,
      },
    ]),
  ),
  media: {
    fontSize: 10,
    lineHeight: 0,
    marginTop: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  quote: {
    fontSize: 10,
    lineHeight: 20,
    marginTop: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  rule: {
    fontSize: 10,
    lineHeight: 0,
    marginTop: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  list: {
    fontSize: 10,
    lineHeight: 20,
    marginTop: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  table: {
    fontSize: 10,
    lineHeight: 20,
    marginTop: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  quoteInset: 40,
  listInset: 20,
  quoteListInset: 20,
  cellInset: 10,
  cellPadding: 10,
  cellLineHeight: 20,
  cellFontSize: 10,
  inlineGap: 4,
  breadcrumbHeight: 20,
}

describe("GIF layout and dimensions", () => {
  it("groups inline images and wraps them according to the available width", () => {
    const blocks = [
      {
        kind: "media" as const,
        items: [
          { width: 250, height: 300 },
          { width: 250, height: 200, url: "first.gif", bytes: 1 },
        ],
        quoteDepth: 0,
        listDepth: 0,
      },
    ]
    assert.equal(
      initialGifCandidates(blocks, { width: 600, height: 200, top: 0, metrics }).length,
      1,
    )
    assert.equal(
      initialGifCandidates(blocks, { width: 300, height: 200, top: 0, metrics }).length,
      0,
    )
  })
  it("uses real image dimensions before deciding whether the first GIF is near the top", () => {
    const blocks = [
      {
        kind: "media" as const,
        items: [{ width: 2000, height: 400 }],
        quoteDepth: 0,
        listDepth: 0,
      },
      {
        kind: "media" as const,
        items: [{ width: 600, height: 300, url: "first.gif", bytes: 1 }],
        quoteDepth: 0,
        listDepth: 0,
      },
    ]
    assert.equal(
      initialGifCandidates(blocks, { width: 600, height: 200, top: 0, metrics }).length,
      1,
    )
  })
  it("infers the missing image dimension while preserving explicit dimensions", () => {
    const info = { width: 1110, height: 720, bytes: 1 }
    assert.deepEqual(sizedImage(info, "auto", 180), { width: 278, height: 180 })
    assert.deepEqual(sizedImage(info, 555, "auto"), { width: 555, height: 360 })
    assert.deepEqual(sizedImage(info, 100, 100), { width: 100, height: 100 })
  })
  it("invalidates asset metadata once the build revision changes", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "devhub-gif-metadata-"))
    const file = path.join(folder, "first.gif")
    try {
      const write = (width: number) => {
        const header = Buffer.alloc(10)
        header.write("GIF89a")
        header.writeUInt16LE(width, 6)
        header.writeUInt16LE(720, 8)
        fs.writeFileSync(file, header)
      }
      const ctx = {
        buildId: "first",
        argv: { directory: folder },
        allFiles: ["first.gif"],
        incremental: true,
      } as unknown as BuildCtx
      const root = (): Root => ({
        type: "root",
        children: [
          {
            type: "element",
            tagName: "img",
            properties: { src: "first.gif", height: 180 },
            children: [],
          },
        ],
      })
      write(1110)
      const first = root()
      annotateGifImages(first, "index" as FullSlug, ctx)
      assert.equal((first.children[0] as Element).properties.width, 278)
      write(2220)
      ctx.buildId = "next"
      const next = root()
      annotateGifImages(next, "index" as FullSlug, ctx)
      assert.equal((next.children[0] as Element).properties.width, 555)
    } finally {
      fs.unlinkSync(file)
      fs.rmdirSync(folder)
    }
  })
  it("can import the manifest builder without loading UI modules", () => {
    assert.equal(typeof createGifManifest, "function")
  })
})

it("shares nested table ordering with Explorer and keeps numbered subtopics together", () => {
  const section = "게임-프로젝트"
  const ast = (links: string[]): Root => ({
    type: "root",
    children: links.map((slug) => ({
      type: "element",
      tagName: "tr",
      properties: {},
      children: [
        { type: "element", tagName: "a", properties: { "data-slug": slug }, children: [] },
      ],
    })),
  })
  const file = (slug: string, links: string[] = []) =>
    ({
      slug,
      filePath: slug + ".md",
      frontmatter: { title: slug },
      htmlAst: ast(links),
    }) as unknown as QuartzPluginData
  const files = [
    file(section + "/index", [section + "/nested/index"]),
    file(section + "/nested/index", [
      section + "/nested/02",
      section + "/nested/01",
      section + "/nested/03_2_child",
      section + "/nested/03_1_parent",
    ]),
    file(section + "/nested/01"),
    file(section + "/nested/02"),
    file(section + "/nested/03_1_parent"),
    file(section + "/nested/03_2_child"),
  ]
  const order = getPortfolioReadingOrder(files)
  assert.deepEqual(getPortfolioFileOrder(files), order)
  assert.ok(order.indexOf(section + "/nested/02") < order.indexOf(section + "/nested/01"))
  assert.ok(
    order.indexOf(section + "/nested/03_1_parent") < order.indexOf(section + "/nested/03_2_child"),
  )
})

it("keeps configured category order regardless of filesystem/input order", () => {
  const files = [...portfolioSections].reverse().map(
    (section) =>
      ({
        slug: `${section.slug}/index`,
        filePath: `${section.slug}/index.md`,
        frontmatter: { title: section.label },
        htmlAst: { type: "root", children: [] },
      }) as unknown as QuartzPluginData,
  )
  assert.deepEqual(
    getPortfolioReadingOrder(files),
    portfolioSections.map((section) => `${section.slug}/index`),
  )
})
