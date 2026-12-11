// Shared build/browser policy. Eligible GIFs load without a byte limit.
export const gifPrefetchConfig = {
  maxConcurrent: 1,
  maxQueue: 24,
  maxAttempts: 3,
  retryDelayMs: 1000,
  minDownlinkMbps: 1,
  startupDelayMs: 2500,
  intentDelayMs: 250,
  navigationDelayMs: 1500,
  maxLayoutBlocks: 64,
  maxLayoutCharacters: 6000,
  initialViewportMultiplier: 1.5,
} as const

export interface GifLayoutMedia {
  width: number
  height: number
  url?: string
  bytes?: number
}
interface Indent {
  quoteDepth: number
  listDepth: number
}
export type GifLayoutBlock =
  | ({ kind: "text"; units: number; tag: string; lines?: number } & Indent)
  | { kind: "space"; role: "rule" | "quote-start" | "quote-end" | "list-start" | "list-end" }
  | ({ kind: "media"; items: GifLayoutMedia[] } & Indent)
  | ({ kind: "table"; rows: number[][] } & Indent)
export type GifManifest = Record<string, GifLayoutBlock[]>
export interface GifCandidate {
  url: string
  bytes: number
}
export interface GifConnection {
  saveData?: boolean
  effectiveType?: string
  downlink?: number
}
export interface GifBoxMetrics {
  fontSize: number
  lineHeight: number
  marginTop: number
  marginBottom: number
  paddingTop: number
  paddingBottom: number
}
export interface GifLayoutMetrics {
  text: Record<string, GifBoxMetrics>
  media: GifBoxMetrics
  quote: GifBoxMetrics
  rule: GifBoxMetrics
  list: GifBoxMetrics
  table: GifBoxMetrics
  quoteInset: number
  listInset: number
  quoteListInset: number
  cellInset: number
  cellPadding: number
  cellLineHeight: number
  cellFontSize: number
  inlineGap: number
  breadcrumbHeight: number
}
export interface GifViewport {
  width: number
  height: number
  top: number
  metrics: GifLayoutMetrics
}

export function gifPrefetchAllowed(online: boolean, connection?: GifConnection) {
  return (
    online &&
    !connection?.saveData &&
    !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "") &&
    (connection?.downlink === undefined || connection.downlink >= gifPrefetchConfig.minDownlinkMbps)
  )
}
export function textLayoutUnits(text: string) {
  return [...text].reduce((sum, char) => sum + (/[^\u0000-\u00ff]/u.test(char) ? 2 : 1), 0)
}

// This is a layout estimate, not a hardcoded font/spacing replica of the theme.
// Account for a possible wrapped line per paragraph/table row near the boundary.
export function initialGifCandidates(
  blocks: readonly GifLayoutBlock[],
  viewport: GifViewport,
): GifCandidate[] {
  const m = viewport.metrics
  let y = viewport.top,
    margin = 0,
    uncertainty = 0
  const limit = viewport.height * gifPrefetchConfig.initialViewportMultiplier
  const enter = (box: GifBoxMetrics, first = false) => {
    y += Math.max(margin, first ? 0 : box.marginTop) + (first ? 0 : box.paddingTop)
    margin = 0
  }
  const leave = (box: GifBoxMetrics) => {
    y += box.paddingBottom
    margin = box.marginBottom
  }
  const widthFor = (block: Indent) =>
    Math.max(
      1,
      viewport.width -
        block.quoteDepth * m.quoteInset -
        block.listDepth * (block.quoteDepth ? m.quoteListInset : m.listInset),
    )
  for (const [index, block] of blocks.entries()) {
    if (y - uncertainty >= limit) break
    if (block.kind === "space") {
      if (block.role === "rule") {
        enter(m.rule)
        leave(m.rule)
      } else {
        const box = block.role.startsWith("quote") ? m.quote : m.list
        if (block.role.endsWith("start")) enter(box)
        else {
          y += margin
          margin = 0
          leave(box)
        }
      }
      continue
    }
    const width = widthFor(block)
    if (block.kind === "media") {
      enter(m.media)
      let usedWidth = 0,
        rowHeight = 0
      for (const item of block.items) {
        const naturalWidth = item.width || width
        const naturalHeight = item.height || (naturalWidth * 9) / 16
        const itemWidth = Math.min(naturalWidth, width)
        const itemHeight = (naturalHeight * itemWidth) / naturalWidth
        const gap = usedWidth ? m.inlineGap : 0
        if (usedWidth && usedWidth + gap + itemWidth > width) {
          y += rowHeight
          usedWidth = 0
          rowHeight = 0
        }
        if (item.url && item.bytes)
          return y - uncertainty < limit ? [{ url: item.url, bytes: item.bytes }] : []
        usedWidth += (usedWidth ? m.inlineGap : 0) + itemWidth
        rowHeight = Math.max(rowHeight, itemHeight)
      }
      y += rowHeight
      leave(m.media)
    } else if (block.kind === "table") {
      enter(m.table)
      for (const row of block.rows) {
        const cellWidth = Math.max(1, width / Math.max(1, row.length) - m.cellInset)
        const lines = Math.max(
          1,
          ...row.map((units) => Math.ceil((units * m.cellFontSize) / 2 / cellWidth)),
        )
        y += lines * m.cellLineHeight + m.cellPadding
        uncertainty += m.cellLineHeight
      }
      leave(m.table)
    } else {
      const style = m.text[block.tag] ?? m.text.p
      enter(style, index === 0 && /^h[1-6]$/.test(block.tag))
      const lines =
        block.lines ?? Math.max(1, Math.ceil((block.units * style.fontSize) / 2 / width))
      y += lines * style.lineHeight
      if (!block.lines && (!/^h[1-6]$/.test(block.tag) || lines > 1))
        uncertainty += style.lineHeight
      leave(style)
    }
  }
  return []
}
