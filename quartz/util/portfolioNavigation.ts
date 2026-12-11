import type { Root, Element, RootContent } from "hast"
import { visit } from "unist-util-visit"
import type { QuartzPluginData } from "../plugins/vfile"
import { getPortfolioSection, portfolioSections } from "./portfolio"
import { toString } from "hast-util-to-string"
import type { FullSlug } from "./path"

export function isPortfolioCard(node: RootContent): boolean {
  return (
    node.type === "element" &&
    node.tagName === "blockquote" &&
    (node.properties.dataCallout === "portfolio-card" ||
      node.properties["data-callout"] === "portfolio-card")
  )
}

// Explicit Markdown callouts supply card text and links; category metadata supplies the theme.
export function getPortfolioCards(root: Root) {
  return root.children
    .filter((node): node is Element => node.type === "element" && isPortfolioCard(node))
    .flatMap((block) => {
      const title = block.children.find(
        (node): node is Element =>
          node.type === "element" &&
          Array.isArray(node.properties.className) &&
          node.properties.className.includes("callout-title"),
      )
      if (!title) return []
      let destination: string | undefined
      let label = ""
      visit(title, "element", (node: Element) => {
        const slug = node.properties["data-slug"]
        if (!destination && node.tagName === "a" && typeof slug === "string") {
          destination = slug
          label = toString(node)
        }
      })
      const section = destination && getPortfolioSection(destination)
      if (!section) return []
      const paragraphs: Element[] = []
      for (const child of block.children) {
        if (child === title || child.type !== "element") continue
        visit(child, "element", (node: Element) => {
          if (node.tagName === "p") paragraphs.push(node)
        })
      }
      const footerText = paragraphs.length ? toString(paragraphs.at(-1)!) : ""
      const divider = footerText.indexOf("|")
      return [
        {
          ...section,
          label,
          destination: destination as FullSlug,
          paragraphs: divider >= 0 ? paragraphs.slice(0, -1) : paragraphs,
          countTemplate: divider >= 0 ? footerText.slice(0, divider).trim() : "{count}",
          browseLabel: divider >= 0 ? footerText.slice(divider + 1).trim() : "둘러보기",
        },
      ]
    })
}

const orderCache = new WeakMap<Root, readonly string[]>()

// Each section's own timeline defines navigation order, independently of Home content.
// Auxiliary links in later columns must not reorder other sections.
export function getPortfolioFileOrder(files: QuartzPluginData[]): readonly string[] {
  const sections = portfolioSections.map((section) => `${section.slug}/index`)
  const order = new Set(sections)
  for (const section of sections) {
    const root = files.find((file) => file.slug === section)?.htmlAst
    if (!root) continue
    let entries = orderCache.get(root)
    if (!entries) {
      const links = new Set<string>()
      visit(root, "element", (row: Element) => {
        if (row.tagName !== "tr") return
        let firstSlug: string | undefined
        visit(row, "element", (element: Element) => {
          const slug = element.properties["data-slug"]
          if (!firstSlug && element.tagName === "a" && typeof slug === "string") firstSlug = slug
        })
        if (firstSlug) links.add(firstSlug)
      })
      entries = [...links]
      orderCache.set(root, entries)
    }
    entries.forEach((slug) => order.add(slug))
  }
  return [...order]
}
