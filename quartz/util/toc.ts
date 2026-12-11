export interface TocHeading {
  depth: number
  text: string
  slug: string
}

export interface TocNode extends TocHeading {
  children: TocNode[]
}

// Only the navigation label changes. Heading text and anchor slugs remain intact.
export function getTocDisplayTitle(text: string): string {
  let title = text
  let previous: string
  // Remove nested notes first, including pipes inside parenthetical descriptions.
  do {
    previous = title
    title = title.replace(/\([^()]*\)|（[^（）]*）/gu, "")
  } while (title !== previous)

  return (
    title
      .split(/[|｜]/, 1)[0]
      // Include legacy pictographs such as U+1F5A7, which are not classified as emoji.
      .replace(
        /(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{1,2}|[\p{Extended_Pictographic}\u{1F300}-\u{1F5FF}][\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D[\p{Extended_Pictographic}\u{1F300}-\u{1F5FF}][\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*)/gu,
        "",
      )
      .replace(/\s+/gu, " ")
      .trim() || "제목 없음"
  )
}

export function buildTocTree(entries: readonly TocHeading[]): TocNode[] {
  const roots: TocNode[] = []
  const ancestors: TocNode[] = []
  for (const entry of entries) {
    while (ancestors.length && ancestors.at(-1)!.depth >= entry.depth) ancestors.pop()
    const node: TocNode = { ...entry, children: [] }
    const parent = ancestors.at(-1)
    const siblings = parent ? parent.children : roots
    siblings.push(node)
    ancestors.push(node)
  }
  return roots
}
