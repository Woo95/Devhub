import type { Root, Element } from "hast"
import { visit } from "unist-util-visit"
import type { QuartzPluginData } from "../plugins/vfile"
import { portfolioSections } from "./portfolio"

const orderCache = new WeakMap<Root, readonly string[]>()

// The first document link in each timeline row defines navigation order.
// Auxiliary links in later columns must not reorder other sections.
export function getPortfolioFileOrder(files: QuartzPluginData[]): readonly string[] {
  const root = files.find((file) => file.slug === "index")?.htmlAst
  const sections = portfolioSections.map((section) => `${section.slug}/index`)
  if (!root) return sections
  const cached = orderCache.get(root)
  if (cached) return cached
  const order = new Set(sections)
  visit(root, "element", (row: Element) => {
    if (row.tagName !== "tr") return
    let firstSlug: string | undefined
    visit(row, "element", (element: Element) => {
      const slug = element.properties["data-slug"]
      if (!firstSlug && element.tagName === "a" && typeof slug === "string") firstSlug = slug
    })
    if (firstSlug) order.add(firstSlug)
  })
  const result = [...order]
  orderCache.set(root, result)
  return result
}
