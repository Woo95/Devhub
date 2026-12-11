import { QuartzComponent, QuartzComponentConstructor } from "./types"
import { resolveRelative, FullSlug } from "../util/path"
import type { Root } from "hast"
import { htmlToJsx } from "../util/jsx"
import Icon from "./Icon"
import { portfolioSections, countPortfolioEntries } from "../util/portfolio"

const PortfolioHome: QuartzComponent = ({ fileData, allFiles, tree }) => {
  if (fileData.slug !== "index") return null
  const root = tree as Root
  const introduction = root.children.find(
    (node) => node.type === "element" && node.tagName === "blockquote",
  )
  const remaining = root.children.filter(
    (node) =>
      node !== introduction &&
      !(node.type === "element" && node.tagName === "h1" && node.properties.id === "hello-world"),
  )
  const slugs = allFiles.flatMap((file) => (file.slug ? [file.slug] : []))
  return (
    <>
      <section class="portfolio-home" aria-label="포트폴리오 둘러보기">
        <div class="portfolio-welcome">
          <p class="portfolio-eyebrow">GAME DEVELOPMENT PORTFOLIO</p>
          <h1>Hello, World!</h1>
          <p class="portfolio-lead">실무 경험부터 직접 만든 게임과 기술 문서까지.</p>
        </div>
        {introduction && (
          <div class="portfolio-about">
            {htmlToJsx(fileData.filePath!, { type: "root", children: [introduction] } as Root)}
          </div>
        )}
        <nav class="portfolio-sections" aria-label="포트폴리오 주요 섹션">
          {portfolioSections.map((section) => (
            <a
              class={`portfolio-section ${section.icon}`}
              href={resolveRelative(fileData.slug!, `${section.slug}/index` as FullSlug)}
              key={section.slug}
              style={{
                "--section-accent": `var(${section.colorVariable}-card)`,
                "--section-tint": `var(${section.colorVariable}-tint)`,
              }}
            >
              <div class="portfolio-section-title">
                <span class="portfolio-section-icon">
                  <Icon name={section.icon} />
                </span>
                <h2>{section.label}</h2>
                <span class="portfolio-arrow" aria-hidden="true">
                  <Icon name="arrow" size={16} />
                </span>
              </div>
              <p>{section.description}</p>
              <div class="portfolio-section-meta">
                <span>
                  <span class="portfolio-count-number">
                    {countPortfolioEntries(section, slugs)}
                  </span>
                  개의 {section.countLabel}
                </span>
                <span class="portfolio-browse">
                  둘러보기 <Icon name="next" size={14} />
                </span>
              </div>
            </a>
          ))}
        </nav>
      </section>
      {htmlToJsx(fileData.filePath!, { type: "root", children: remaining } as Root)}
    </>
  )
}

export default (() => PortfolioHome) satisfies QuartzComponentConstructor
