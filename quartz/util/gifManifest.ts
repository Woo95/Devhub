import type { Element, Root, RootContent } from "hast"
import { toString } from "hast-util-to-string"
import { visit } from "unist-util-visit"
import { clone } from "./clone"
import type { BuildCtx } from "./ctx"
import type { ProcessedContent } from "../plugins/vfile"
import { renderTranscludes } from "./transclude"
import { annotateGifImages, localImageInfo, sizedImage } from "./gifMedia"
import {
  gifPrefetchConfig,
  GifLayoutBlock,
  GifManifest,
  GifLayoutMedia,
  textLayoutUnits,
} from "./gifPrefetch"
import { getPortfolioReadingOrder } from "./portfolioNavigation"
import type { FullSlug } from "./path"

async function layoutBlocks(root: Root, slug: FullSlug, ctx: BuildCtx): Promise<GifLayoutBlock[]> {
  const blocks: GifLayoutBlock[] = []
  const dimensions = new WeakMap<Element, GifLayoutMedia>()
  const metadata: Promise<void>[] = []
  visit(root, "element", (node: Element) => {
    if (!["img", "video", "iframe"].includes(node.tagName)) return
    metadata.push(
      (async () => {
        const src = node.properties.src
        const info =
          node.tagName === "img" && typeof src === "string"
            ? await localImageInfo(src, slug, ctx)
            : undefined
        const size = sizedImage(
          info ?? { width: 0, height: 0, bytes: 0 },
          node.properties.width,
          node.properties.height,
        )
        const bytes = Number(node.properties["data-gif-bytes"])
        dimensions.set(node, {
          ...size,
          ...(bytes && typeof src === "string" ? { url: src, bytes } : {}),
        })
      })(),
    )
  })
  await Promise.all(metadata)
  let characters = 0
  function push(block: GifLayoutBlock) {
    if (blocks.length < gifPrefetchConfig.maxLayoutBlocks) blocks.push(block)
  }
  function mediaIn(node: Element) {
    const items: GifLayoutMedia[] = []
    visit(node, "element", (child: Element) => {
      const item = dimensions.get(child)
      if (item) items.push(item)
    })
    return items
  }
  function walk(node: RootContent, quoteDepth = 0, listDepth = 0) {
    if (
      blocks.length >= gifPrefetchConfig.maxLayoutBlocks ||
      characters > gifPrefetchConfig.maxLayoutCharacters ||
      node.type !== "element"
    )
      return
    const media = dimensions.get(node)
    if (media) {
      push({ kind: "media", items: [media], quoteDepth, listDepth })
      return
    }
    if (node.tagName === "hr") {
      push({ kind: "space", role: "rule" })
      return
    }
    if (node.tagName === "table") {
      const rows: number[][] = []
      visit(node, "element", (row: Element) => {
        if (row.tagName === "tr")
          rows.push(
            row.children
              .filter(
                (child): child is Element =>
                  child.type === "element" && ["th", "td"].includes(child.tagName),
              )
              .map((cell) => textLayoutUnits(toString(cell))),
          )
      })
      push({ kind: "table", rows, quoteDepth, listDepth })
      characters += toString(node).length
      return
    }
    if (/^h[1-6]$/.test(node.tagName) || ["p", "li", "pre"].includes(node.tagName)) {
      // List children have their own blocks rather than being counted twice.
      const children = node.children.filter(
        (child) => child.type !== "element" || !["ul", "ol"].includes(child.tagName),
      )
      const text = children
        .map((child) => toString(child))
        .join("")
        .trim()
      if (text) {
        push({
          kind: "text",
          units: textLayoutUnits(text),
          tag: node.tagName,
          ...(node.tagName === "pre" ? { lines: text.split("\n").length } : {}),
          quoteDepth,
          listDepth,
        })
        characters += text.length
      }
      const items = mediaIn(node)
      if (items.length) push({ kind: "media", items, quoteDepth, listDepth })
      node.children
        .filter((child) => child.type === "element" && ["ul", "ol"].includes(child.tagName))
        .forEach((child) => walk(child, quoteDepth, listDepth))
      return
    }
    const quoted = node.tagName === "blockquote"
    const listed = ["ul", "ol"].includes(node.tagName)
    if (quoted) push({ kind: "space", role: "quote-start" })
    if (listed) push({ kind: "space", role: "list-start" })
    const firstElement = node.children.find((child) => child.type === "element")
    const children =
      node.tagName === "details" && !node.properties.open
        ? node.children.filter((child) => child.type === "element" && child.tagName === "summary")
        : node.children
    for (const child of children) {
      if (
        quoted &&
        child === firstElement &&
        child.type === "element" &&
        child.tagName === "h1" &&
        (node.properties.className as string[] | undefined)?.includes("transclude")
      )
        continue
      walk(
        child,
        quoteDepth + Number(quoted),
        listDepth + Number(["ul", "ol"].includes(node.tagName)),
      )
    }
    if (quoted) push({ kind: "space", role: "quote-end" })
    if (listed) push({ kind: "space", role: "list-end" })
  }
  root.children.forEach((node) => walk(node))
  return blocks
}

export async function createGifManifest(
  ctx: BuildCtx,
  content: ProcessedContent[],
): Promise<GifManifest> {
  const manifest: GifManifest = {}
  const allFiles = content.map(([, file]) => file.data)
  const bySlug = new Map<string, ProcessedContent>(
    content.map((entry) => [entry[1].data.slug!, entry]),
  )
  for (const path of getPortfolioReadingOrder(allFiles)) {
    const entry = bySlug.get(path)
    if (!entry) continue
    const [tree, file] = entry
    const root = clone(tree) as Root
    const slug = file.data.slug!
    renderTranscludes(root, ctx.cfg.configuration, slug, { allFiles })
    annotateGifImages(root, slug, ctx)
    const blocks = await layoutBlocks(root, slug, ctx)
    if (blocks.some((block) => block.kind === "media" && block.items.some((item) => item.bytes)))
      manifest[slug] = blocks
  }
  return manifest
}
