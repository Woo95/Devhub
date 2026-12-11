import { ComponentChildren } from "preact"
import { htmlToJsx } from "../../util/jsx"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "../types"
import PortfolioHomeConstructor from "../PortfolioHome"

const PortfolioHome = PortfolioHomeConstructor()
const Content: QuartzComponent = (props: QuartzComponentProps) => {
  const { fileData, tree } = props
  const content =
    fileData.slug === "index" ? (
      <PortfolioHome {...props} />
    ) : (
      (htmlToJsx(fileData.filePath!, tree) as ComponentChildren)
    )
  const classes: string[] = fileData.frontmatter?.cssclasses ?? []
  const classString = ["popover-hint", ...classes].join(" ")
  return <article class={classString}>{content}</article>
}

export default (() => Content) satisfies QuartzComponentConstructor
