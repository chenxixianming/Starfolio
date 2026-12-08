// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

// Only runs in the isolated, first-party child. No Tauri permissions or login form access.
;(() => {
  if (window !== window.top || location.protocol !== "https:") return
  const here = new URL(location.href)
  const id = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(here.pathname)?.[1]
  const short = (text, n = 240) => String(text ?? "").slice(0, n)
  const videoId = value => /^BV[a-zA-Z0-9]{10}$/.test(value)
  const api = async path => {
    const response = await fetch("https://api.bilibili.com/x/web-interface/" + path, {
      credentials: "include",
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw Error("http")
    const body = await response.json()
    if (body.code !== 0 || !body.data) throw Error("api")
    return body.data
  }
  const style = css => {
    const apply = () => {
      const sheet = document.createElement("style")
      sheet.textContent = css
      document.documentElement.append(sheet)
    }
    if (document.documentElement) apply()
    else document.addEventListener("DOMContentLoaded", apply, { once: true })
  }
  if (here.hostname === "search.bilibili.com" && /^\/video\/?$/.test(here.pathname)) {
    const keyword = here.searchParams.get("keyword")
    const page = Number(here.searchParams.get("page")) || 1
    let state = { kind: "search", keyword, page, loading: true }
    const accept = data => {
      if (!Array.isArray(data?.result)) return false
      const rows = data.result
        .filter(r => r?.type === "video" && videoId(r.bvid) && !r.is_ad)
        .slice(0, 50)
        .map(r => ({
          bvid: r.bvid,
          title: short(r.title)
            .replace(/<[^>]*>/g, "")
            .replaceAll("&amp;", "&"),
          cover: short(r.pic, 600),
          author: short(r.author, 80),
          duration: short(r.duration, 16),
          plays: Number(r.play) || 0,
        }))
      if (!rows.length && data.result.length) return false
      state = {
        kind: "search",
        keyword,
        page,
        rows,
        pages: Math.min(50, Number(data.numPages) || page),
      }
      return true
    }
    // Reuse an official video-category response when the SPA fetches it.
    // The site supplies its own authentication. Never inspect other response bodies.
    const relevant = uri => {
      try {
        const url = new URL(uri, location.href)
        return (
          url.origin === "https://api.bilibili.com" &&
          /^\/x\/web-interface\/(wbi\/)?search\/type$/.test(url.pathname) &&
          url.searchParams.get("search_type") === "video" &&
          url.searchParams.get("keyword") === keyword &&
          Number(url.searchParams.get("page") || 1) === page
        )
      } catch {
        return false
      }
    }
    const original = window.fetch
    window.fetch = async function (...args) {
      const response = await original.apply(this, args)
      if (relevant(response.url))
        response
          .clone()
          .json()
          .then(body => accept(body?.data))
          .catch(() => {})
      return response
    }
    const open = XMLHttpRequest.prototype.open
    XMLHttpRequest.prototype.open = function (...args) {
      if (relevant(args[1]))
        this.addEventListener(
          "load",
          () => {
            try {
              accept(
                (this.responseType === "json" ? this.response : JSON.parse(this.responseText))
                  ?.data,
              )
            } catch {}
          },
          { once: true },
        )
      return open.apply(this, args)
    }
    // Server-rendered pages may not issue a client-side search request.
    setTimeout(async () => {
      if (state.rows) return
      try {
        const query = new URLSearchParams({
          search_type: "video",
          keyword,
          page: String(page),
          order: "totalrank",
        })
        const data = await api("search/type?" + query)
        if (!state.rows) accept(data)
      } catch {}
      if (!state.rows) state = { kind: "search", keyword, page, fallback: true }
    }, 900)
    style(
      ".bili-header,.search-header,.search-tabs,.search-navbar,.search-sticky-header,.bili-footer,.fixed-sidenav-storage-item,.ad-report{display:none!important} body{min-width:0!important}.search-content{padding-top:0!important}",
    )
    document.addEventListener(
      "click",
      event => {
        const link = event.target.closest?.("a[href]")
        if (!link) return
        event.preventDefault()
        event.stopImmediatePropagation()
        const url = new URL(link.href, location.href)
        const match = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(url.pathname)
        if (url.origin === "https://www.bilibili.com" && match)
          state = { ...state, selected: match[1] }
      },
      true,
    )
    window.__guideRead = () => state
    return
  }
  if (here.hostname !== "www.bilibili.com" || !id) return
  const page = Number(here.searchParams.get("p")) || 1
  let detail,
    escaped = false,
    media,
    played = false,
    lastTime,
    previous
  const find = () =>
    document.querySelector(
      "#bilibili-player video, .bpx-player-video-wrap video, #playerWrap video",
    )
  const partsOf = data =>
    Array.isArray(data?.pages)
      ? data.pages.slice(0, 2000).map(p => ({
          page: Number(p.page),
          cid: short(p.cid, 24),
          part: short(p.part, 160),
        }))
      : []
  api("view?bvid=" + id)
    .then(data => {
      if (data.bvid === id) detail = data
    })
    .catch(() => {})
  style(
    "html,body{overflow:hidden!important;margin:0!important;min-width:0!important;background:#000!important} #playerWrap,#playerWrap .player-wrap,#bilibili-player{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;z-index:2147483000!important;background:#000!important} .bpx-player-container,.bpx-player-primary-area{height:100%!important;width:100%!important} .bili-header,.mini-player-window,.bpx-player-ctrl-web,.bpx-player-ctrl-full,.bpx-player-ctrl-pip,.bpx-player-ending-related,.bpx-player-ending-recommend{display:none!important}",
  )
  document.addEventListener(
    "keydown",
    e => {
      if (e.key === "Escape") escaped = true
    },
    true,
  )
  window.__guideControl = (action, value) => {
    const v = find()
    if (!v) return
    if (action === "pause") v.pause()
    if (action === "play") {
      if (v.paused) v.play().catch(() => {})
      else v.pause()
    }
    if (action === "speed") v.playbackRate = Math.min(3, Math.max(0.5, value))
    if (action === "skip" || action === "seek" || action === "resume") {
      if (!Number.isFinite(v.duration)) return
      v.currentTime = Math.max(
        0,
        Math.min(v.duration - 0.05, action === "skip" ? v.currentTime + value : value),
      )
      if (action === "resume") {
        lastTime = undefined
        played = false
      }
    }
  }
  window.__guideRead = () => {
    const current = new URL(location.href)
    const actual = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(current.pathname)?.[1]
    const index = Number(current.searchParams.get("p")) || 1
    if (actual !== id || index !== page) return { kind: "changed", bvid: actual, page: index }
    const meta = detail || window.__INITIAL_STATE__?.videoData
    const parts = partsOf(meta)
    const active = parts.find(item => item.page === page)
    const v = find()
    if (v !== media) {
      media = v
      played = false
      lastTime = undefined
      previous = undefined
    }
    if (v) {
      const dt = v.currentTime - lastTime
      if (!v.seeking && dt > 0 && dt < 6 && (previous || !v.paused)) played = true
      previous = !v.paused
      lastTime = v.currentTime
    }
    const escapePressed = escaped
    escaped = false
    return {
      kind: "watch",
      bvid: id,
      page,
      parts,
      cid: active?.cid || "",
      part: active?.part || "",
      title: short(meta?.title || document.querySelector("h1")?.textContent || id),
      author: short(meta?.owner?.name, 100),
      cover: short(meta?.pic, 600),
      position: v?.currentTime || 0,
      duration: Number.isFinite(v?.duration) ? v.duration : 0,
      paused: v?.paused ?? true,
      ended: v?.ended ?? false,
      rate: v?.playbackRate || 1,
      played,
      ready: !!v?.seekable?.length,
      escape: escapePressed,
    }
  }
})()
