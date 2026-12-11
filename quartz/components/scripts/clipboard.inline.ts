document.addEventListener("nav", () => {
  const copyIcon = document.getElementById("clipboard-icon-copy") as HTMLTemplateElement | null
  const checkIcon = document.getElementById("clipboard-icon-check") as HTMLTemplateElement | null
  if (!copyIcon || !checkIcon) return
  const copyGraphic = copyIcon.content
  const checkGraphic = checkIcon.content
  const els = document.getElementsByTagName("pre")
  for (let i = 0; i < els.length; i++) {
    const codeBlock = els[i].getElementsByTagName("code")[0]
    if (codeBlock) {
      const source = (
        codeBlock.dataset.clipboard ? JSON.parse(codeBlock.dataset.clipboard) : codeBlock.innerText
      ).replace(/\n\n/g, "\n")
      const button = document.createElement("button")
      button.className = "clipboard-button"
      button.type = "button"
      button.replaceChildren(copyGraphic.cloneNode(true))
      button.ariaLabel = "Copy source"
      let resetTimer: ReturnType<typeof setTimeout> | undefined
      let disposed = false
      function onClick() {
        navigator.clipboard.writeText(source).then(
          () => {
            if (disposed) return
            button.blur()
            button.replaceChildren(checkGraphic.cloneNode(true))
            clearTimeout(resetTimer)
            resetTimer = setTimeout(() => {
              button.replaceChildren(copyGraphic.cloneNode(true))
              button.style.borderColor = ""
            }, 2000)
          },
          (error) => console.error(error),
        )
      }
      button.addEventListener("click", onClick)
      window.addCleanup(() => {
        disposed = true
        clearTimeout(resetTimer)
        button.removeEventListener("click", onClick)
      })
      els[i].prepend(button)
    }
  }
})
