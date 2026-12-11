export const portfolioSections = [
  {
    slug: "실무-경험",
    label: "실무 경험",
    icon: "work",
    colorVariable: "--portfolio-work",
    countLabel: "업무 분야",
    countMode: "documents",
  },
  {
    slug: "게임-프로젝트",
    label: "게임 프로젝트",
    icon: "games",
    colorVariable: "--portfolio-games",
    countLabel: "프로젝트",
    countMode: "children",
  },
  {
    slug: "기술-문서",
    label: "기술 문서",
    icon: "notes",
    colorVariable: "--portfolio-notes",
    countLabel: "기술 문서",
    countMode: "documents",
  },
] as const

export type PortfolioSection = (typeof portfolioSections)[number]

export function getPortfolioSection(slug: string) {
  return portfolioSections.find(
    (section) => slug === section.slug || slug.startsWith(`${section.slug}/`),
  )
}

export function countPortfolioEntries(
  section: Pick<PortfolioSection, "slug" | "countMode">,
  slugs: Iterable<string>,
) {
  const entries = new Set<string>()
  for (const slug of slugs) {
    if (!slug.startsWith(`${section.slug}/`)) continue
    const relative = slug.slice(section.slug.length + 1)
    if (section.countMode === "documents") {
      if (relative !== "index" && !relative.endsWith("/index")) entries.add(relative)
    } else {
      const path = relative.replace(/\/index$/, "")
      if (path !== "index" && !path.includes("/")) entries.add(path)
    }
  }
  return entries.size
}
