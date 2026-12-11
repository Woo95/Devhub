import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"
import type { FileTrieNode } from "./quartz/util/fileTrie"
import { getPortfolioFileOrder } from "./quartz/util/portfolioNavigation"

const explorerOptions = {
  title: "포트폴리오",
  fileOrder: getPortfolioFileOrder,
  filterFn: (node: FileTrieNode) => !node.displayName.includes("Do Not Open"),
}

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [
    Component.PageTitle({ title: "WOO's DEVHUB" }),
    Component.Search(),
    Component.Darkmode(),
    Component.GitHubLink({ url: "https://github.com/Woo95" }),
  ],
  afterBody: [],
  footer: Component.Footer({
    links: {
      GitHub: "https://github.com/jackyzha0/quartz",
      "Discord Community": "https://discord.gg/cRFFHYye7t",
    },
  }),
}

// components for pages that display a single page (e.g. a single note)
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    Component.ConditionalRender({
      component: Component.Breadcrumbs(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.TagList(),
  ],
  left: [Component.Explorer(explorerOptions)],
  right: [
    Component.Graph(),
    Component.ConditionalRender({
      component: Component.DesktopOnly(Component.TableOfContents()),
      condition: (page) => page.fileData.slug !== "index",
    }),
  ],
}

// components for pages that display lists of pages  (e.g. tags or folders)
export const defaultListPageLayout: PageLayout = {
  beforeBody: [Component.Breadcrumbs()],
  left: [Component.Explorer(explorerOptions)],
  right: [Component.Graph(), Component.DesktopOnly(Component.TableOfContents())],
}
