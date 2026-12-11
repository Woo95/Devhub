import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  CodeXml,
  Copy,
  FileText,
  Folder,
  Gamepad2,
  House,
  Menu,
  Moon,
  Network,
  Search,
  Sun,
} from "lucide-preact"

const icons = {
  home: House,
  work: BriefcaseBusiness,
  games: Gamepad2,
  notes: CodeXml,
  file: FileText,
  folder: Folder,
  chevron: ChevronDown,
  chevronRight: ChevronRight,
  menu: Menu,
  search: Search,
  sun: Sun,
  moon: Moon,
  graph: Network,
  arrow: ArrowUpRight,
  next: ArrowRight,
  copy: Copy,
  check: Check,
}

export type IconName = keyof typeof icons

interface IconProps {
  name: IconName
  size?: number
  class?: string
  label?: string
}

// Render the same Lucide stroke and accessibility defaults throughout the UI.
export default function Icon({ name, size = 20, class: className = "", label }: IconProps) {
  const Glyph = icons[name]
  return (
    <Glyph
      class={`ui-icon ${className}`.trim()}
      size={size}
      strokeWidth={1.75}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      focusable="false"
    />
  )
}
