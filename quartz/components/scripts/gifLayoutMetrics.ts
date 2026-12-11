import type { GifBoxMetrics, GifLayoutMetrics } from "../../util/gifPrefetch"

// Probe the existing article styles offscreen, without copying theme values into JS.
export function readGifLayoutMetrics(center: HTMLElement): GifLayoutMetrics {
  const probe = document.createElement("div")
  probe.setAttribute("aria-hidden", "true")
  probe.inert = true
  probe.style.cssText =
    "position:absolute;visibility:hidden;pointer-events:none;width:0;height:0;overflow:hidden"
  probe.innerHTML = `<nav class="breadcrumb-container">Home</nav><article><h1>x</h1><h2>x</h2><h3>x</h3><h4>x</h4><h5>x</h5><h6>x</h6><p>x</p><pre>x</pre><ul><li>x</li></ul><blockquote><ul><li>x</li></ul></blockquote><hr><p data-media><img width="1" height="1"></p><div class="table-container"><table><tbody><tr><td>x</td></tr></tbody></table></div><span style="white-space:pre"> </span></article>`
  center.append(probe)
  try {
    const px = (value: string) => Number.parseFloat(value) || 0
    const style = (selector: string) => getComputedStyle(probe.querySelector(selector)!)
    const box = (selector: string): GifBoxMetrics => {
      const s = style(selector)
      const fontSize = px(s.fontSize)
      return {
        fontSize,
        lineHeight: px(s.lineHeight) || fontSize,
        marginTop: px(s.marginTop),
        marginBottom: px(s.marginBottom),
        paddingTop: px(s.paddingTop) + px(s.borderTopWidth),
        paddingBottom: px(s.paddingBottom) + px(s.borderBottomWidth),
      }
    }
    const inset = (selector: string) => {
      const s = style(selector)
      return px(s.paddingLeft) + px(s.paddingRight) + px(s.borderLeftWidth) + px(s.borderRightWidth)
    }
    const text = Object.fromEntries(
      ["p", "li", "pre", "h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => [tag, box(tag)]),
    )
    const cell = box("td")
    const breadcrumb = box(".breadcrumb-container")
    return {
      text,
      media: box("p[data-media]"),
      quote: box("blockquote"),
      rule: box("hr"),
      list: box("ul"),
      table: box(".table-container"),
      quoteInset: inset("blockquote"),
      listInset: inset("ul"),
      quoteListInset: inset("blockquote ul"),
      cellInset: inset("td"),
      cellPadding: cell.paddingTop + cell.paddingBottom,
      cellLineHeight: cell.lineHeight,
      cellFontSize: cell.fontSize,
      inlineGap: probe.querySelector("span")!.getBoundingClientRect().width,
      breadcrumbHeight: breadcrumb.lineHeight + breadcrumb.marginTop + breadcrumb.marginBottom,
    }
  } finally {
    probe.remove()
  }
}
