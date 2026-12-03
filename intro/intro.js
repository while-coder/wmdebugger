document.documentElement.classList.add("js")

const screenshotTabs = document.querySelector(".screenshot-tabs")
const screenshots = [...screenshotTabs.querySelectorAll('[role="tab"]')].map(tab => ({
  tab,
  panel: document.getElementById(tab.getAttribute("aria-controls")),
}))

function selectScreenshot(selectedIndex) {
  screenshots.forEach(({ tab, panel }, index) => {
    const selected = index === selectedIndex
    tab.setAttribute("aria-selected", String(selected))
    tab.tabIndex = selected ? 0 : -1
    panel.hidden = !selected
  })
}

screenshots.forEach(({ tab, panel }, index) => {
  panel.setAttribute("role", "tabpanel")
  panel.setAttribute("aria-labelledby", tab.id)
  tab.addEventListener("click", () => selectScreenshot(index))
  tab.addEventListener("keydown", event => {
    const nextIndex = {
      ArrowRight: (index + 1) % screenshots.length,
      ArrowLeft: (index - 1 + screenshots.length) % screenshots.length,
      Home: 0,
      End: screenshots.length - 1,
    }[event.key]
    if (nextIndex === undefined) return
    event.preventDefault()
    selectScreenshot(nextIndex)
    screenshots[nextIndex].tab.focus()
  })
})
selectScreenshot(0)
screenshotTabs.hidden = false

const menu = document.querySelector(".menu-button")
const navigation = document.getElementById("site-nav")
menu.hidden = false
function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open))
  menu.textContent = open ? "收起" : "菜单"
  navigation.classList.toggle("is-open", open)
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"))
navigation.addEventListener("click", event => {
  if (event.target.closest("a")) setMenu(false)
})
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false)
    menu.focus()
  }
})

const copyButton = document.querySelector("[data-copy]")
const code = document.getElementById(copyButton.dataset.copy)
const copyFeedback = document.querySelector(".copy-feedback")
copyButton.hidden = false
function selectCode() {
  const selection = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(code)
  selection.removeAllRanges()
  selection.addRange(range)
  copyFeedback.textContent = "代码已选中，请使用系统复制操作。"
}
copyButton.addEventListener("click", async () => {
  if (!window.isSecureContext || !navigator.clipboard) {
    selectCode()
    return
  }
  try {
    await navigator.clipboard.writeText(code.textContent.trim())
    copyFeedback.textContent = "代码已复制。请替换 Server 地址与公钥后使用。"
  } catch {
    selectCode()
  }
})
