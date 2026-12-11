import type { FolderState } from "../Explorer"

export function parseFolderState(raw: string | null): FolderState[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]")
    if (!Array.isArray(value)) return []
    return value.filter(
      (entry): entry is FolderState =>
        entry !== null &&
        typeof entry === "object" &&
        typeof entry.path === "string" &&
        typeof entry.collapsed === "boolean",
    )
  } catch {
    return []
  }
}
