const reader = document.querySelector(".reader-layout")

function isPlainClick(event) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
}

function setCurrent(links, current, value) {
  for (const link of links) {
    if (link === current) link.setAttribute("aria-current", value)
    else link.removeAttribute("aria-current")
  }
}

function contentsFor(sections, hashPrefix, className) {
  const list = document.createElement("ul")
  for (const section of sections) {
    const item = document.createElement("li")
    const link = document.createElement("a")
    link.href = `#${hashPrefix}${section.id}`
    link.textContent = section.querySelector("h2").textContent
    item.append(link)
    list.append(item)
  }

  const contents = document.createElement("nav")
  contents.className = className
  contents.setAttribute("aria-label", "本页目录")
  contents.append(list)
  return contents
}

function enableReader(layout) {
  const sidebar = layout.querySelector(".reader-sidebar")
  const menu = layout.querySelector(".reader-menu-button")
  const main = layout.querySelector(".reader-main")
  const article = main.querySelector(".reader-article")
  const message = main.querySelector(".reader-message")
  const query = layout.querySelector("#doc-query")
  const searchStatus = layout.querySelector("#search-status")
  const groups = [...sidebar.querySelectorAll(".catalog-group")]
  const links = [...sidebar.querySelectorAll("[data-article]")]
  const bySlug = new Map(links.map(link => [link.dataset.article, link]))
  const byPath = new Map(links.map(link => [new URL(link.href).pathname, link]))
  const cache = new Map()
  const compact = window.matchMedia("(max-width: 680px)")
  let currentSlug
  let pendingRequest

  function setMenu(open) {
    sidebar.toggleAttribute("data-menu-open", open)
    menu.setAttribute("aria-expanded", String(open))
  }

  function filter() {
    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    let count = 0
    for (const group of groups) {
      let countInGroup = 0
      for (const item of group.querySelectorAll(".catalog-list li")) {
        const searchable = `${item.textContent} ${item.dataset.keywords} ${item.dataset.summary}`.toLowerCase()
        const match = terms.every(term => searchable.includes(term))
        item.hidden = !match
        if (match) countInGroup++
      }
      group.hidden = countInGroup === 0
      if (terms.length && countInGroup) group.open = true
      count += countInGroup
    }
    searchStatus.textContent = terms.length ? (count ? `找到 ${count} 篇文档` : "没有匹配的文档") : ""
  }

  function scrollToSection(sectionId) {
    const section = [...article.querySelectorAll("section[id]")].find(section => section.id === sectionId)
    const topicLinks = [...article.querySelectorAll(".article-contents a")]
    setCurrent(topicLinks, topicLinks.find(link => link.hash === location.hash), "location")
    if (section) {
      section.scrollIntoView({ block: "start" })
    } else if (compact.matches) {
      window.scrollTo(0, 0)
    } else {
      main.scrollTop = 0
    }
  }

  async function renderRoute() {
    const [requestedSlug, sectionId] = location.hash.slice(1).split("/")
    const link = bySlug.get(requestedSlug) ?? links[0]
    const slug = link.dataset.article
    const group = link.closest("details")
    group.open = true
    setCurrent(links, link, "page")
    pendingRequest?.abort()
    message.hidden = true
    if (currentSlug === slug) {
      article.removeAttribute("aria-busy")
      scrollToSection(sectionId)
      return
    }

    const request = new AbortController()
    pendingRequest = request
    article.setAttribute("aria-busy", "true")
    try {
      let html = cache.get(slug)
      if (!html) {
        const response = await fetch(link.href, { signal: request.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        html = await response.text()
      }
      if (request.signal.aborted) return
      const source = new DOMParser().parseFromString(html, "text/html").querySelector("main.article-content")
      if (!source) throw new Error("Missing article")
      cache.set(slug, html)
      source.querySelector(".breadcrumb")?.remove()
      source.querySelector(".doc-footer")?.remove()
      for (const asset of source.querySelectorAll("[href], [src]")) {
        for (const attribute of ["href", "src"]) {
          const address = asset.getAttribute(attribute)
          if (address) asset.setAttribute(attribute, new URL(address, link.href).href)
        }
      }
      const sections = source.querySelectorAll(":scope > section[id]")
      const contents = contentsFor(sections, `${slug}/`, "article-contents")
      source.querySelector(".requirements").after(contents)
      article.replaceChildren(...source.children)
      article.querySelectorAll(".copy-button").forEach(button => { button.hidden = false })
      currentSlug = slug
      document.title = `${article.querySelector("h1").textContent} · WMDebugger 文档`
      scrollToSection(sectionId)
    } catch {
      if (request.signal.aborted) return
      const fallback = document.createElement("a")
      fallback.href = link.href
      fallback.textContent = "打开独立页面"
      message.replaceChildren("文档加载失败。", fallback)
      message.hidden = false
    } finally {
      if (!request.signal.aborted) {
        article.removeAttribute("aria-busy")
        pendingRequest = undefined
      }
    }
  }

  function openArticle(link, focusArticle = false) {
    const hash = `#${link.dataset.article}`
    if (compact.matches) {
      setMenu(false)
      focusArticle = true
    }
    if (focusArticle) main.focus({ preventScroll: true })
    if (location.hash === hash) void renderRoute()
    else location.hash = hash
  }

  layout.addEventListener("click", event => {
    if (!isPlainClick(event)) return
    const anchor = event.target.closest("a")
    if (!anchor || message.contains(anchor)) return
    const url = new URL(anchor.href)
    const articleLink = url.origin === location.origin && byPath.get(url.pathname)
    if (!articleLink) return
    event.preventDefault()
    openArticle(articleLink, main.contains(anchor))
  })
  menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"))
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault()
    main.focus({ preventScroll: true })
  })
  query.addEventListener("input", filter)
  query.addEventListener("keydown", event => {
    if (event.isComposing) return
    if (event.key === "Escape" && query.value) {
      event.preventDefault()
      query.value = ""
      filter()
    }
    if (event.key === "Enter" && query.value.trim()) {
      const first = sidebar.querySelector(".catalog-group:not([hidden]) li:not([hidden]) a")
      if (first) openArticle(first, true)
    }
  })
  document.addEventListener("keydown", event => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return
    if (document.querySelector("dialog[open]")) return
    event.preventDefault()
    if (compact.matches) setMenu(true)
    query.focus()
  })
  window.addEventListener("hashchange", renderRoute)
  layout.classList.add("reader-enhanced")
  menu.hidden = false
  query.closest(".doc-search").hidden = false
  filter()
  void renderRoute()
}

if (reader) {
  enableReader(reader)
} else {
  const sidebar = document.querySelector(".article-sidebar")
  if (sidebar) {
    const sections = document.querySelectorAll(".article-content > section[id]")
    const contents = contentsFor(sections, "", "toc")
    const title = document.createElement("h2")
    title.textContent = "本页目录"
    contents.prepend(title)
    sidebar.append(contents)
    sidebar.hidden = false
    const links = [...contents.querySelectorAll("a")]
    const update = () => setCurrent(links, links.find(link => link.hash === location.hash), "location")
    window.addEventListener("hashchange", update)
    update()
  }
}

let screenshotDialog

function openScreenshot(link, thumbnail) {
  if (!screenshotDialog) {
    screenshotDialog = document.createElement("dialog")
    screenshotDialog.className = "screenshot-dialog"
    screenshotDialog.setAttribute("aria-label", "文档截图")
    const close = document.createElement("button")
    close.type = "button"
    close.className = "dialog-close"
    close.textContent = "关闭"
    close.addEventListener("click", () => screenshotDialog.close())
    screenshotDialog.append(close, document.createElement("img"))
    screenshotDialog.addEventListener("click", event => {
      if (event.target === screenshotDialog) screenshotDialog.close()
    })
    document.body.append(screenshotDialog)
  }
  const image = screenshotDialog.querySelector("img")
  image.src = link.href
  image.alt = thumbnail.alt
  screenshotDialog.showModal()
}

const feedbackTimers = new WeakMap()
async function copyCode(button) {
  const code = button.closest(".code-block").querySelector("code")
  try {
    await navigator.clipboard.writeText(code.textContent)
    button.textContent = "已复制"
  } catch {
    const range = document.createRange()
    range.selectNodeContents(code)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    button.textContent = "已选中，请手动复制"
  }
  clearTimeout(feedbackTimers.get(button))
  feedbackTimers.set(button, setTimeout(() => { button.textContent = "复制代码" }, 2200))
}

document.querySelectorAll(".copy-button").forEach(button => { button.hidden = false })
document.addEventListener("click", event => {
  const copy = event.target.closest(".copy-button")
  if (copy) void copyCode(copy)
  if (!isPlainClick(event) || typeof HTMLDialogElement === "undefined") return
  const link = event.target.closest(".workspace-image a")
  const image = link?.querySelector("img")
  if (!image) return
  event.preventDefault()
  openScreenshot(link, image)
})
