import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import style from "./styles/explorer.scss"

// @ts-ignore
import script from "./scripts/explorer.inline"
import { classNames } from "../util/lang"
import { i18n } from "../i18n"
import { FileTrieNode } from "../util/fileTrie"
import OverflowListFactory from "./OverflowList"
import { concatenateResources } from "../util/resources"
import { FullSlug, resolveRelative } from "../util/path"
import Icon from "./Icon"
import { portfolioSections } from "../util/portfolio"
import type { QuartzPluginData } from "../plugins/vfile"

type OrderEntries = "sort" | "filter" | "map"

export interface Options {
  title?: string
  folderDefaultState: "collapsed" | "open"
  folderClickBehavior: "collapse" | "link"
  useSavedState: boolean
  fileOrder?: (files: QuartzPluginData[]) => readonly string[]
  sortFn: (a: FileTrieNode, b: FileTrieNode) => number
  filterFn: (node: FileTrieNode) => boolean
  mapFn: (node: FileTrieNode) => void
  order: OrderEntries[]
}

const defaultOptions: Options = {
  folderDefaultState: "collapsed",
  folderClickBehavior: "link",
  useSavedState: true,
  mapFn: (node) => {
    return node
  },
  sortFn: (a, b) => {
    // Sort order: folders first, then files. Sort folders and files alphabeticall
    if ((!a.isFolder && !b.isFolder) || (a.isFolder && b.isFolder)) {
      // numeric: true: Whether numeric collation should be used, such that "1" < "2" < "10"
      // sensitivity: "base": Only strings that differ in base letters compare as unequal. Examples: a ≠ b, a = á, a = A
      return a.displayName.localeCompare(b.displayName, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    }

    if (!a.isFolder && b.isFolder) {
      return 1
    } else {
      return -1
    }
  },
  filterFn: (node) => node.slugSegment !== "tags",
  order: ["filter", "map", "sort"],
}

export type FolderState = {
  path: string
  collapsed: boolean
}

export default ((userOpts?: Partial<Options>) => {
  const opts: Options = { ...defaultOptions, ...userOpts }
  const { OverflowList, overflowListAfterDOMLoaded } = OverflowListFactory()

  const Explorer: QuartzComponent = ({
    cfg,
    fileData,
    allFiles,
    displayClass,
  }: QuartzComponentProps) => {
    return (
      <div
        class={classNames(displayClass, "explorer")}
        role="navigation"
        aria-label={opts.title ?? i18n(cfg.locale).components.explorer.title}
        data-behavior={opts.folderClickBehavior}
        data-collapsed={opts.folderDefaultState}
        data-savestate={opts.useSavedState}
        data-file-order={JSON.stringify(opts.fileOrder?.(allFiles) ?? [])}
        data-data-fns={JSON.stringify({
          order: opts.order,
          sortFn: opts.sortFn.toString(),
          filterFn: opts.filterFn.toString(),
          mapFn: opts.mapFn.toString(),
        })}
      >
        <button
          type="button"
          class="explorer-toggle mobile-explorer hide-until-loaded"
          data-mobile={true}
          aria-controls="explorer-content"
          aria-label="포트폴리오 메뉴"
        >
          <Icon name="menu" size={24} class="lucide-menu" />
        </button>
        <div class="explorer-content" id="explorer-content">
          <a
            class={`explorer-home${fileData.slug === "index" ? " active" : ""}`}
            href={resolveRelative(fileData.slug!, "index" as FullSlug)}
            aria-current={fileData.slug === "index" ? "page" : undefined}
          >
            <span class="explorer-home-icon" aria-hidden="true">
              <Icon name="home" size={16} />
            </span>
            <span>Home</span>
          </a>
          <OverflowList class="explorer-ul" />
        </div>
        <template id="template-file">
          <li>
            <a href="#">
              <span class="explorer-item-icon" aria-hidden="true">
                <Icon name="file" size={16} />
              </span>
              <span class="explorer-item-label" />
            </a>
          </li>
        </template>
        <template id="template-folder">
          <li>
            <div class="folder-container">
              <Icon name="chevron" size={12} class="folder-icon" />
              <span class="explorer-item-icon" aria-hidden="true">
                <Icon name="folder" size={16} />
              </span>
              <div>
                <button class="folder-button">
                  <span class="folder-title"></span>
                </button>
              </div>
            </div>
            <div class="folder-outer">
              <ul class="content"></ul>
            </div>
          </li>
        </template>
        {portfolioSections.map((section) => (
          <template id={`template-explorer-icon-${section.icon}`} key={section.slug}>
            <Icon name={section.icon} size={16} />
          </template>
        ))}
      </div>
    )
  }

  Explorer.css = style
  Explorer.afterDOMLoaded = concatenateResources(script, overflowListAfterDOMLoaded)
  return Explorer
}) satisfies QuartzComponentConstructor
