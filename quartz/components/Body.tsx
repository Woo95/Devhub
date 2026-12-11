// @ts-ignore
import clipboardScript from "./scripts/clipboard.inline"
import clipboardStyle from "./styles/clipboard.scss"
// @ts-ignore
import gifPrefetchScript from "./scripts/gifPrefetch.inline"
// @ts-ignore
import gifLoadingScript from "./scripts/gifLoading.inline"
import { concatenateResources } from "../util/resources"
import { pathToRoot } from "../util/path"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import Icon from "./Icon"

const Body: QuartzComponent = ({ children, fileData }: QuartzComponentProps) => {
  return (
    <div id="quartz-body" data-gif-prefetch-root={pathToRoot(fileData.slug!)}>
      {children}
      <template id="clipboard-icon-copy">
        <Icon name="copy" size={16} />
      </template>
      <template id="clipboard-icon-check">
        <Icon name="check" size={16} class="clipboard-success" />
      </template>
    </div>
  )
}

Body.afterDOMLoaded = concatenateResources(clipboardScript, gifLoadingScript, gifPrefetchScript)
Body.css = clipboardStyle

export default (() => Body) satisfies QuartzComponentConstructor
