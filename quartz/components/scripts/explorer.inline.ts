import { FileTrieNode } from "../../util/fileTrie"
import { FullSlug, resolveRelative, simplifySlug } from "../../util/path"
import { ContentDetails } from "../../plugins/emitters/contentIndex"
import { preparePortfolioExplorer } from "../../util/portfolioExplorer"
import { installExplorerTreeLines } from "./explorerTree"
import { getPortfolioSection } from "../../util/portfolio"
import type { FolderState, Options } from "../Explorer"
import { parseFolderState } from "./explorerState"

type ParsedOptions = Omit<Options, "title" | "fileOrder">

let currentExplorerState = new Map<string, boolean>()
function saveExplorerState() {
  // Active-page ancestors can open automatically without a toggle click.
  document.querySelectorAll<HTMLElement>(".explorer .folder-container").forEach((container) => {
    const path = container.dataset.folderpath
    const children = container.nextElementSibling
    if (path && children?.classList.contains("folder-outer")) {
      currentExplorerState.set(path, !children.classList.contains("open"))
    }
  })
  localStorage.setItem(
    "fileTree",
    JSON.stringify([...currentExplorerState].map(([path, collapsed]) => ({ path, collapsed }))),
  )
}

function collapseAllFolders(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  for (const path of currentExplorerState.keys()) currentExplorerState.set(path, true)
  document
    .querySelectorAll(".explorer .folder-outer")
    .forEach((folder) => folder.classList.remove("open"))
  document
    .querySelectorAll(".explorer .folder-button")
    .forEach((button) => button.setAttribute("aria-expanded", "false"))
  document.querySelectorAll(".explorer-ul").forEach((list) => {
    list.scrollTop = 0
  })
  sessionStorage.setItem("explorerScrollTop", "0")
  saveExplorerState()
}

function toggleExplorer(this: HTMLElement) {
  const nearestExplorer = this.closest(".explorer") as HTMLElement
  if (!nearestExplorer) return
  const explorerCollapsed = nearestExplorer.classList.toggle("collapsed")
  nearestExplorer.setAttribute(
    "aria-expanded",
    nearestExplorer.getAttribute("aria-expanded") === "true" ? "false" : "true",
  )

  if (!explorerCollapsed) {
    // Stop <html> from being scrollable when mobile explorer is open
    document.documentElement.classList.add("mobile-no-scroll")
  } else {
    document.documentElement.classList.remove("mobile-no-scroll")
  }
}

function toggleFolder(evt: MouseEvent) {
  evt.stopPropagation()
  const target = evt.currentTarget as Element | null
  const folderContainer = target?.closest<HTMLElement>(".folder-container")
  if (!folderContainer) return
  const childFolderContainer = folderContainer.nextElementSibling as HTMLElement | null
  if (!childFolderContainer) return

  childFolderContainer.classList.toggle("open")

  // Collapse folder container
  const isCollapsed = !childFolderContainer.classList.contains("open")
  setFolderState(childFolderContainer, isCollapsed)
  folderContainer
    .querySelector(".folder-button")
    ?.setAttribute("aria-expanded", String(!isCollapsed))

  currentExplorerState.set(folderContainer.dataset.folderpath!, isCollapsed)
  saveExplorerState()
}

function createFileNode(currentSlug: FullSlug, node: FileTrieNode): HTMLLIElement {
  const template = document.getElementById("template-file") as HTMLTemplateElement
  const clone = template.content.cloneNode(true) as DocumentFragment
  const li = clone.querySelector("li") as HTMLLIElement
  const a = li.querySelector("a") as HTMLAnchorElement
  li.dataset.section = node.slug.split("/")[0]
  const section = getPortfolioSection(node.slug)
  if (section) li.style.setProperty("--nav-accent", `var(${section.colorVariable})`)
  a.href = resolveRelative(currentSlug, node.slug)
  a.dataset.for = node.slug
  const label = a.querySelector(".explorer-item-label") as HTMLElement
  label.textContent = node.displayName

  if (currentSlug === node.slug) {
    a.classList.add("active")
    a.setAttribute("aria-current", "page")
  }

  return li
}

function createFolderNode(
  currentSlug: FullSlug,
  node: FileTrieNode,
  opts: ParsedOptions,
): HTMLLIElement {
  const template = document.getElementById("template-folder") as HTMLTemplateElement
  const clone = template.content.cloneNode(true) as DocumentFragment
  const li = clone.querySelector("li") as HTMLLIElement
  const folderContainer = li.querySelector(".folder-container") as HTMLElement
  const titleContainer = folderContainer.querySelector("div") as HTMLElement
  const folderOuter = li.querySelector(".folder-outer") as HTMLElement
  const ul = folderOuter.querySelector("ul") as HTMLUListElement

  const folderPath = node.slug
  li.dataset.section = folderPath.split("/")[0]
  const section = getPortfolioSection(folderPath)
  if (section) li.style.setProperty("--nav-accent", `var(${section.colorVariable})`)
  folderContainer.dataset.folderpath = folderPath
  const iconName = section && folderPath === `${section.slug}/index` ? section.icon : undefined
  if (iconName) {
    const iconTemplate = document.getElementById(
      `template-explorer-icon-${iconName}`,
    ) as HTMLTemplateElement | null
    const iconContainer = folderContainer.querySelector(".explorer-item-icon")
    if (iconTemplate && iconContainer) {
      iconContainer.replaceChildren(iconTemplate.content.cloneNode(true))
    }
  }
  if (!node.isFolder || (!iconName && node.data !== null)) {
    // Document-backed branches use a file icon; category and synthetic folder icons stay intact.
    const fileTemplate = document.getElementById("template-file") as HTMLTemplateElement
    const fileIcon = fileTemplate.content.querySelector(".explorer-item-icon svg")!
    folderContainer.querySelector(".explorer-item-icon")!.replaceChildren(fileIcon.cloneNode(true))
    if (!node.isFolder) folderContainer.classList.add("document-branch")
  }

  // A synthetic folder without an index document has no content page to navigate to.
  if (opts.folderClickBehavior === "link" && (!node.isFolder || node.data !== null)) {
    // Replace button with link for link behavior
    const button = titleContainer.querySelector(".folder-button") as HTMLElement
    const a = document.createElement("a")
    a.href = resolveRelative(currentSlug, folderPath)
    a.dataset.for = folderPath
    a.className = "folder-title"
    a.textContent = node.displayName
    if (currentSlug === folderPath) {
      a.classList.add("active")
      a.setAttribute("aria-current", "page")
    }
    button.replaceWith(a)
  } else {
    const span = titleContainer.querySelector(".folder-title") as HTMLElement
    span.textContent = node.displayName
  }

  // if the saved state is collapsed or the default state is collapsed
  const isCollapsed =
    currentExplorerState.get(folderPath) ?? opts.folderDefaultState === "collapsed"

  // if this folder is a prefix of the current path we
  // want to open it anyways
  const simpleFolderPath = simplifySlug(folderPath)
  const folderIsPrefixOfCurrentSlug = node.isFolder
    ? currentSlug === folderPath || currentSlug.startsWith(`${simpleFolderPath}/`)
    : node.entries().some(([slug]) => slug === currentSlug)
  if (currentSlug === folderPath || folderIsPrefixOfCurrentSlug) {
    folderContainer.classList.add("in-active-trail")
  }

  if (!isCollapsed || folderIsPrefixOfCurrentSlug) {
    folderOuter.classList.add("open")
  }
  folderContainer
    .querySelector(".folder-button")
    ?.setAttribute("aria-expanded", String(folderOuter.classList.contains("open")))

  for (const child of node.children) {
    const childNode =
      child.isFolder || child.children.length > 0
        ? createFolderNode(currentSlug, child, opts)
        : createFileNode(currentSlug, child)
    ul.appendChild(childNode)
  }

  return li
}

async function setupExplorer(currentSlug: FullSlug, signal: AbortSignal) {
  const allExplorers = document.querySelectorAll("div.explorer") as NodeListOf<HTMLElement>

  for (const explorer of allExplorers) {
    const dataFns = JSON.parse(explorer.dataset.dataFns || "{}")
    const opts: ParsedOptions = {
      folderClickBehavior: (explorer.dataset.behavior || "collapse") as "collapse" | "link",
      folderDefaultState: (explorer.dataset.collapsed || "collapsed") as "collapsed" | "open",
      useSavedState: explorer.dataset.savestate === "true",
      order: dataFns.order || ["filter", "map", "sort"],
      sortFn: new Function("return " + (dataFns.sortFn || "undefined"))(),
      filterFn: new Function("return " + (dataFns.filterFn || "undefined"))(),
      mapFn: new Function("return " + (dataFns.mapFn || "undefined"))(),
    }

    // Get folder state from local storage
    const storageTree = localStorage.getItem("fileTree")
    const serializedExplorerState = opts.useSavedState ? parseFolderState(storageTree) : []
    const oldIndex = new Map<string, boolean>(
      serializedExplorerState.map((entry: FolderState) => [entry.path, entry.collapsed]),
    )

    const data = await fetchData
    if (signal.aborted) return
    const entries = [...Object.entries(data)] as [FullSlug, ContentDetails][]
    const trie = FileTrieNode.fromEntries(entries)
    const fileOrder = new Map<string, number>(
      (JSON.parse(explorer.dataset.fileOrder ?? "[]") as string[]).map((slug, index) => [
        slug,
        index,
      ]),
    )

    // Apply functions in order
    for (const fn of opts.order) {
      switch (fn) {
        case "filter":
          if (opts.filterFn) trie.filter(opts.filterFn)
          break
        case "map":
          if (opts.mapFn) trie.map(opts.mapFn)
          break
        case "sort":
          trie.sort((a, b) => {
            const rank =
              (fileOrder.get(a.slug) ?? fileOrder.size) - (fileOrder.get(b.slug) ?? fileOrder.size)
            return rank || opts.sortFn?.(a, b) || 0
          })
          break
      }
    }

    preparePortfolioExplorer(trie)

    // Documents with subtopics share the normal expand/collapse state handling.
    const expandableNodes = trie
      .entries()
      .filter(([, node]) => node.isFolder || node.children.length > 0)
    currentExplorerState = new Map(
      expandableNodes.map(([path, node]) => {
        const previousState = oldIndex.get(path)
        return [
          path,
          previousState === undefined
            ? node.isFolder && opts.folderDefaultState === "collapsed"
            : previousState,
        ] as const
      }),
    )

    const explorerUl = explorer.querySelector<HTMLElement>(".explorer-ul")
    if (!explorerUl) continue

    // Home and the sidebar gutters sit outside the native list scroll area.
    const scrollRegion = explorer.closest<HTMLElement>(".sidebar.left") ?? explorer
    const routeWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.defaultPrevented ||
        !event.deltaY ||
        explorer.classList.contains("collapsed")
      )
        return
      const target = event.target
      if (
        target instanceof Node &&
        explorerUl.contains(target) &&
        explorerUl.scrollHeight > explorerUl.clientHeight
      )
        return

      event.preventDefault()
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? Number.parseFloat(getComputedStyle(explorerUl).lineHeight) || 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? explorerUl.clientHeight
            : 1
      explorerUl.scrollBy({ top: event.deltaY * unit, behavior: "instant" })
    }
    scrollRegion.addEventListener("wheel", routeWheel, { passive: false })
    window.addCleanup(() => scrollRegion.removeEventListener("wheel", routeWheel))

    // Create and insert new content
    const fragment = document.createDocumentFragment()
    for (const child of trie.children) {
      const node =
        child.isFolder || child.children.length > 0
          ? createFolderNode(currentSlug, child, opts)
          : createFileNode(currentSlug, child)

      fragment.appendChild(node)
    }
    explorerUl.insertBefore(fragment, explorerUl.firstChild)
    installExplorerTreeLines(explorer)

    // restore explorer scrollTop position if it exists
    const scrollTop = sessionStorage.getItem("explorerScrollTop")
    if (scrollTop) {
      explorerUl.scrollTop = parseInt(scrollTop)
    } else {
      // try to scroll to the active element if it exists
      const activeElement = explorerUl.querySelector(".active")
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: "smooth" })
      }
    }

    // Set up event handlers
    const explorerButtons = explorer.getElementsByClassName(
      "explorer-toggle",
    ) as HTMLCollectionOf<HTMLElement>
    for (const button of explorerButtons) {
      button.addEventListener("click", toggleExplorer)
      window.addCleanup(() => button.removeEventListener("click", toggleExplorer))
    }

    // Set up folder click handlers
    {
      const folderButtons = explorer.getElementsByClassName(
        "folder-button",
      ) as HTMLCollectionOf<HTMLElement>
      for (const button of folderButtons) {
        button.addEventListener("click", toggleFolder)
        window.addCleanup(() => button.removeEventListener("click", toggleFolder))
      }
    }

    const folderIcons = explorer.getElementsByClassName(
      "folder-icon",
    ) as HTMLCollectionOf<HTMLElement>
    for (const icon of folderIcons) {
      icon.addEventListener("click", toggleFolder)
      window.addCleanup(() => icon.removeEventListener("click", toggleFolder))
    }
  }
}

document.addEventListener("prenav", () => {
  saveExplorerState()
  // save explorer scrollTop position
  const explorer = document.querySelector(".explorer-ul")
  if (!explorer) return
  sessionStorage.setItem("explorerScrollTop", explorer.scrollTop.toString())
})

document.addEventListener("nav", async (e: CustomEventMap["nav"]) => {
  const currentSlug = e.detail.url
  const controller = new AbortController()
  window.addCleanup(() => controller.abort())
  const homeLogo = document.querySelector<HTMLAnchorElement>(".page-title a")
  homeLogo?.addEventListener("click", collapseAllFolders)
  window.addCleanup(() => homeLogo?.removeEventListener("click", collapseAllFolders))
  await setupExplorer(currentSlug, controller.signal)
  if (controller.signal.aborted) return

  // if mobile hamburger is visible, collapse by default
  for (const explorer of document.getElementsByClassName("explorer")) {
    const mobileExplorer = explorer.querySelector(".mobile-explorer")
    if (!mobileExplorer) return

    const isMobile = mobileExplorer.checkVisibility()
    explorer.classList.toggle("collapsed", isMobile)
    explorer.setAttribute("aria-expanded", String(!isMobile))
    document.documentElement.classList.remove("mobile-no-scroll")

    mobileExplorer.classList.remove("hide-until-loaded")
  }
})

window.addEventListener("resize", function () {
  const explorer = document.querySelector(".explorer")
  const mobileExplorer = explorer?.querySelector(".mobile-explorer")
  if (!explorer || !mobileExplorer) return

  const isMobile = mobileExplorer.checkVisibility()
  // Desktop navigation stays visible without a title toggle, including after a resize.
  if (!isMobile) {
    explorer.classList.remove("collapsed")
    explorer.setAttribute("aria-expanded", "true")
  }
  document.documentElement.classList.toggle(
    "mobile-no-scroll",
    isMobile && !explorer.classList.contains("collapsed"),
  )
})

function setFolderState(folderElement: HTMLElement, collapsed: boolean) {
  return collapsed ? folderElement.classList.remove("open") : folderElement.classList.add("open")
}
