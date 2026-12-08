// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

// Only runs in the isolated, first-party child. No Tauri permissions or login form access.
;(() => {
  if (window !== window.top || location.protocol !== "https:") return
  const here = new URL(location.href)
  const id = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(here.pathname)?.[1]
  const short = (text, n = 240) => String(text ?? "").slice(0, n)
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
    // The official page handles search, sorting and pagination directly.
    let selected = null
    style(
      ".bili-header,.search-header,.search-tabs,.search-navbar,.search-sticky-header,.bili-footer,.fixed-sidenav-storage-item,.ad-report{display:none!important} body{min-width:0!important}.search-content{padding-top:0!important}",
    )
    document.addEventListener(
      "click",
      event => {
        const link = event.target.closest?.("a[href]")
        if (!link) return
        const url = new URL(link.href, location.href)
        if (url.origin === here.origin && /^\/video\/?$/.test(url.pathname)) return
        event.preventDefault()
        event.stopImmediatePropagation()
        const match = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(url.pathname)
        if (url.origin === "https://www.bilibili.com" && match) selected = match[1]
      },
      true,
    )
    window.__guideRead = () => {
      const result = {
        kind: "search",
        selected,
        page: Number(new URL(location.href).searchParams.get("page")) || 1,
      }
      selected = null
      return result
    }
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
  // Reclaim the sender strip without hiding the video controls or danmaku overlay.
  style(`
    #bilibili-player .bpx-player-sending-area, .bpx-player-sending-area,
    .bilibili-player-video-sendbar { display:none !important; }
    #bilibili-player .bpx-player-primary-area,
    #bilibili-player .bpx-player-video-area {
      height:100% !important; max-height:100% !important; padding-bottom:0 !important;
    }
  `)
  document.addEventListener(
    "keydown",
    e => {
      if (e.key === "Escape") escaped = true
    },
    true,
  )
  let suspended = false
  let wasPlaying = false
  document.addEventListener(
    "play",
    event => {
      if (suspended && event.target === find()) {
        wasPlaying = true
        event.target.pause()
      }
    },
    true,
  )
  window.__guideControl = (action, value) => {
    const v = find()
    if (action === "suspend") {
      if (!suspended) wasPlaying = !!v && !v.paused && !v.ended
      suspended = true
      v?.pause()
      return
    }
    if (action === "restore") {
      const restart = suspended && wasPlaying
      suspended = false
      if (restart && v && !v.ended) v.play().catch(() => {})
      return
    }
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
