const gifSelector = ".center article img[data-gif-bytes]"

function updateGifLoading(image: HTMLImageElement) {
  const frame = image.parentElement
  if (!frame?.classList.contains("gif-loading")) return
  const state = !image.complete ? "loading" : image.naturalWidth ? "loaded" : "error"
  frame.dataset.gifState = state
  frame.setAttribute("aria-busy", String(state === "loading"))
  const label = frame.querySelector<HTMLElement>(".gif-loading-label")!
  label.textContent = state === "error" ? "GIF를 불러오지 못했습니다." : "GIF 로딩 중…"
}

function setupGifLoading() {
  document.querySelectorAll<HTMLImageElement>(gifSelector).forEach((image) => {
    if (!image.parentElement?.classList.contains("gif-loading")) {
      const frame = document.createElement("span")
      frame.className = "gif-loading"
      const label = document.createElement("span")
      label.className = "gif-loading-label"
      label.setAttribute("role", "status")
      image.before(frame)
      frame.append(image, label)
    }
    updateGifLoading(image)
  })
}

function onGifResource(event: Event) {
  const image = event.target
  if (image instanceof HTMLImageElement && image.matches(gifSelector)) updateGifLoading(image)
}

// Capture image events once; SPA navigation reuses these listeners.
document.addEventListener("load", onGifResource, true)
document.addEventListener("error", onGifResource, true)
document.addEventListener("nav", setupGifLoading)
setupGifLoading()
