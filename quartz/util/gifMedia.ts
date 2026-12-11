import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"
import type { Root } from "hast"
import { visit } from "unist-util-visit"
import type { BuildCtx } from "./ctx"
import { FullSlug, slugifyFilePath } from "./path"

interface ImageInfo {
  width: number
  height: number
  bytes: number
}
interface AssetCache {
  buildId: string
  files: Map<string, string>
  gifs: Map<string, ImageInfo | undefined>
  images: Map<string, Promise<ImageInfo | undefined>>
}
const assetCaches = new WeakMap<BuildCtx, AssetCache>()

function assetsFor(ctx: BuildCtx) {
  let cache = assetCaches.get(ctx)
  // Build IDs also change for incremental rebuilds; share the map within a build.
  if (!cache || cache.buildId !== ctx.buildId) {
    cache = {
      buildId: ctx.buildId,
      files: new Map(
        ctx.allFiles.map((file) => [slugifyFilePath(file), path.join(ctx.argv.directory, file)]),
      ),
      gifs: new Map(),
      images: new Map(),
    }
    assetCaches.set(ctx, cache)
  }
  return cache
}

function localFile(src: string, slug: FullSlug, cache: AssetCache) {
  if (/^(?:[a-z]+:|\/\/)/i.test(src)) return
  try {
    return cache.files.get(
      decodeURIComponent(new URL(src, `https://quartz.invalid/${slug}`).pathname.slice(1)),
    )
  } catch {
    return
  }
}

function gifInfo(file: string, cache: AssetCache) {
  if (cache.gifs.has(file)) return cache.gifs.get(file)
  let info: ImageInfo | undefined
  try {
    const header = Buffer.alloc(10)
    const handle = fs.openSync(file, "r")
    try {
      fs.readSync(handle, header, 0, header.length, 0)
    } finally {
      fs.closeSync(handle)
    }
    if (/^GIF8[79]a$/.test(header.toString("ascii", 0, 6))) {
      const width = header.readUInt16LE(6),
        height = header.readUInt16LE(8)
      if (width && height) info = { width, height, bytes: fs.statSync(file).size }
    }
  } catch {
    /* Files can disappear while the content watcher rebuilds. */
  }
  cache.gifs.set(file, info)
  return info
}

export function sizedImage(info: ImageInfo, widthValue: unknown, heightValue: unknown) {
  const positive = (value: unknown) => {
    const number = Number(value)
    return Number.isFinite(number) && number > 0 ? number : undefined
  }
  const width = positive(widthValue),
    height = positive(heightValue)
  return {
    width:
      width ??
      (height && info.height ? Math.round((height * info.width) / info.height) : info.width),
    height:
      height ??
      (width && info.width ? Math.round((width * info.height) / info.width) : info.height),
  }
}

// Layout metadata only: leave non-GIF HTML attributes and authored styling alone.
export async function localImageInfo(src: string, slug: FullSlug, ctx: BuildCtx) {
  const cache = assetsFor(ctx)
  const file = localFile(src, slug, cache)
  if (!file) return
  if (/\.gif$/i.test(file)) return gifInfo(file, cache)
  let promise = cache.images.get(file)
  if (!promise) {
    promise = sharp(file)
      .metadata()
      .then((meta) =>
        meta.width && meta.height
          ? { width: meta.width, height: meta.height, bytes: fs.statSync(file).size }
          : undefined,
      )
      .catch(() => undefined)
    cache.images.set(file, promise)
  }
  return promise
}

export function annotateGifImages(root: Root, slug: FullSlug, ctx: BuildCtx) {
  const cache = assetsFor(ctx)
  visit(root, "element", (node) => {
    if (node.tagName !== "img" || typeof node.properties.src !== "string") return
    const src = node.properties.src
    if (!/\.gif(?:[?#]|$)/i.test(src)) return
    const file = localFile(src, slug, cache)
    const info = file && gifInfo(file, cache)
    if (!info) return
    const dimensions = sizedImage(info, node.properties.width, node.properties.height)
    if (!Number(node.properties.width) || !Number(node.properties.height))
      node.properties["data-gif-auto-height"] = "true"
    node.properties.width = dimensions.width
    node.properties.height = dimensions.height
    node.properties["data-gif-bytes"] = info.bytes
    node.properties.decoding = "async"
  })
}
