declare module "*.scss" {
  const content: string
  export = content
}

// dom custom event
interface CustomEventMap {
  navstart: CustomEvent<{ url: string }>
  prenav: CustomEvent<{}>
  nav: CustomEvent<{ url: FullSlug }>
  themechange: CustomEvent<{ theme: "light" | "dark" }>
}

type ContentIndex = Record<FullSlug, ContentDetails>
declare const fetchData: Promise<ContentIndex>
