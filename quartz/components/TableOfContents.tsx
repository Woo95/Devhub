import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import legacyStyle from "./styles/legacyToc.scss"
import modernStyle from "./styles/toc.scss"
import { classNames } from "../util/lang"
import { buildTocTree, getTocDisplayTitle, TocNode } from "../util/toc"
import Icon from "./Icon"

// @ts-ignore
import script from "./scripts/toc.inline"
import { i18n } from "../i18n"

interface Options {
  layout: "modern" | "legacy"
}

const defaultOptions: Options = {
  layout: "modern",
}

function TocItems({ nodes }: { nodes: TocNode[] }) {
  return (
    <>
      {nodes.map((entry) => {
        const title = getTocDisplayTitle(entry.text)
        return (
          <li key={entry.slug} class={`toc-item depth-${entry.depth}`}>
            <div class="toc-row">
              <a class="toc-link" href={`#${entry.slug}`} data-for={entry.slug}>
                <span class="toc-item-icon" aria-hidden="true">
                  <Icon name="file" size={16} />
                </span>
                <span class="toc-item-label">{title}</span>
              </a>
            </div>
            {entry.children.length > 0 && (
              <ul class="toc-children">
                <TocItems nodes={entry.children} />
              </ul>
            )}
          </li>
        )
      })}
    </>
  )
}

export default ((opts?: Partial<Options>) => {
  const layout = opts?.layout ?? defaultOptions.layout
  const TableOfContents: QuartzComponent = ({
    fileData,
    displayClass,
    cfg,
  }: QuartzComponentProps) => {
    if (!fileData.toc?.length) {
      return null
    }

    return (
      <div class={classNames(displayClass, "toc")}>
        <div class="toc-header">
          <h3>{i18n(cfg.locale).components.tableOfContents.title}</h3>
        </div>
        <div class="toc-content" id="toc-content">
          <div class="toc-tree">
            <ul class="toc-tree-list">
              <TocItems nodes={buildTocTree(fileData.toc)} />
            </ul>
          </div>
        </div>
      </div>
    )
  }

  TableOfContents.css = modernStyle
  TableOfContents.afterDOMLoaded = script

  const LegacyTableOfContents: QuartzComponent = ({ fileData, cfg }: QuartzComponentProps) => {
    if (!fileData.toc) {
      return null
    }
    return (
      <div class="toc toc-legacy">
        <div class="toc-header">
          <h3>{i18n(cfg.locale).components.tableOfContents.title}</h3>
        </div>
        <ul>
          {fileData.toc.map((tocEntry) => (
            <li key={tocEntry.slug} class={`depth-${tocEntry.depth}`}>
              <a href={`#${tocEntry.slug}`} data-for={tocEntry.slug}>
                {getTocDisplayTitle(tocEntry.text)}
              </a>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  LegacyTableOfContents.css = legacyStyle

  return layout === "modern" ? TableOfContents : LegacyTableOfContents
}) satisfies QuartzComponentConstructor
