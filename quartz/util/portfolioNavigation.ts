import type { Root, Element, RootContent } from "hast"
import { visit } from "unist-util-visit"
import type { QuartzPluginData } from "../plugins/vfile"
import { getPortfolioSection, portfolioSections } from "./portfolio"
import { toString } from "hast-util-to-string"
import type { FullSlug } from "./path"
import { FileTrieNode } from "./fileTrie"
import { preparePortfolioExplorer } from "./portfolioExplorer"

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

function getTableFileOrder(root: Root): readonly string[] {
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
  return entries
}

// Read each category top to bottom, expanding a listed folder before its next sibling.
// Synthetic folders inherit their parent's table order; unlisted entries follow by path.
export function getPortfolioReadingOrder(files: QuartzPluginData[]): readonly string[] {
  const entries = files.flatMap((file) => {
    if (!file.slug || !getPortfolioSection(file.slug)) return []
    const data = {
      slug: file.slug,
      title: file.frontmatter?.title ?? file.slug,
      filePath: file.filePath ?? file.slug,
      file,
    }
    return [[file.slug, data] as [FullSlug, typeof data]]
  })
  const trie = FileTrieNode.fromEntries(entries)
  function walk(node: typeof trie, inherited: readonly string[] = []) {
    const root = node.data?.file.htmlAst
    const ownOrder = root ? getTableFileOrder(root) : []
    function rank(child: typeof trie, tableOrder: readonly string[]) {
      const path = child.slug.replace(/\/index$/, "")
      const index = tableOrder.findIndex((slug) => {
        const target = slug.replace(/\/index$/, "")
        return target === path || (child.isFolder && target.startsWith(`${path}/`))
      })
      return index < 0 ? tableOrder.length : index
    }
    const tableOrder =
      ownOrder.length && node.children.some((child) => rank(child, ownOrder) < ownOrder.length)
        ? ownOrder
        : inherited
    const ranks = new Map(node.children.map((child) => [child, rank(child, tableOrder)]))
    const children = [...node.children].sort(
      (a, b) =>
        ranks.get(a)! - ranks.get(b)! || a.slug.localeCompare(b.slug, undefined, { numeric: true }),
    )
    node.children = children
    children.forEach((child) => walk(child, tableOrder))
  }
  const sections = portfolioSections.flatMap((section) => {
    const node = trie.findNode([section.slug])
    return node ? [node] : []
  })
  sections.forEach((node) => walk(node))
  preparePortfolioExplorer(trie)
  return sections.flatMap((section) =>
    section.entries().flatMap(([, node]) => (node.data ? [node.data.slug] : [])),
  )
}

// Explorer and preloading consume exactly the same table/hierarchy ordering.
export const getPortfolioFileOrder = getPortfolioReadingOrder
