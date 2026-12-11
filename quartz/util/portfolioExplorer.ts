import { FileTrieNode } from "./fileTrie"

interface ExplorerEntry {
  slug: string
  title: string
  filePath: string
}

const subtopicNumber = /^(\d+)_(\d+)_/

// A numbered subtopic opts its sibling group into the numbered navigation convention.
// Plain numbered documents in unrelated folders retain their original labels.
function hasNumberedSubtopics<T extends ExplorerEntry>(parent?: FileTrieNode<T>) {
  return parent?.children.some((node) => !node.isFolder && subtopicNumber.test(node.slugSegment))
}

export function getExplorerDisplayName<T extends ExplorerEntry>(
  node: FileTrieNode<T>,
  parent?: FileTrieNode<T>,
): string {
  return !node.isFolder && hasNumberedSubtopics(parent)
    ? node.displayName.replace(/^\d+(?:_\d+)?_/, "")
    : node.displayName
}

// Change only the navigation tree; source paths, document titles, and URLs stay intact.
export function preparePortfolioExplorer<T extends ExplorerEntry>(trie: FileTrieNode<T>) {
  function prepare(parent: FileTrieNode<T>) {
    parent.children.filter((node) => node.isFolder).forEach(prepare)
    if (!hasNumberedSubtopics(parent)) return
    const parents = new Map<string, FileTrieNode<T>>()
    for (const node of parent.children) {
      if (node.isFolder) continue
      const number = subtopicNumber.exec(node.slugSegment)
      if (number?.[2] === "1") parents.set(number[1], node)
      node.displayName = getExplorerDisplayName(node, parent)
    }
    parent.children = parent.children.filter((node) => {
      if (node.isFolder) return true
      const number = subtopicNumber.exec(node.slugSegment)
      const owner = number && parents.get(number[1])
      if (!owner || owner === node) return true
      owner.children.push(node)
      return false
    })
  }
  prepare(trie)
}
