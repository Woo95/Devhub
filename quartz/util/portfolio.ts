export const portfolioSections = [
  {
    slug: "실무-경험",
    label: "실무 경험",
    icon: "work",
    colorVariable: "--portfolio-work",
    countLabel: "업무 분야",
    countMode: "documents",
    description: "이 섹션은 근무한 회사를 기준으로 정리한 저의 실무 경험과 주요 업무를 소개합니다.",
  },
  {
    slug: "게임-프로젝트",
    label: "게임 프로젝트",
    icon: "games",
    colorVariable: "--portfolio-games",
    countLabel: "프로젝트",
    countMode: "children",
    description:
      "이 섹션은 사용 언어와 도구를 기준으로 정리한 저의 게임 개발 프로젝트를 소개합니다.",
  },
  {
    slug: "기술-문서",
    label: "기술 문서",
    icon: "notes",
    colorVariable: "--portfolio-notes",
    countLabel: "기술 문서",
    countMode: "documents",
    description: "이 섹션은 사용 언어와 도구를 기준으로 정리한 저의 기술 노트를 소개합니다.",
  },
] as const

export type PortfolioSection = (typeof portfolioSections)[number]

export function getPortfolioSection(slug: string) {
  return portfolioSections.find(
    (section) => slug === section.slug || slug.startsWith(`${section.slug}/`),
  )
}

export function countPortfolioEntries(section: PortfolioSection, slugs: Iterable<string>) {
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
