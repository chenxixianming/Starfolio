// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

;(() => {
  const host = location.hostname
  const path = location.pathname
  const out = {
    version: 1,
    kind: "other",
    url: location.href,
    identity: { mid: "", name: "", face: "" },
    search: null,
    player: null,
    escape: false,
  }
  const state = window.__INITIAL_STATE__ || {}
  const stateUser = state.user
  const user = stateUser || {}
  let mid = user.mid != null ? String(user.mid) : ""
  const name = user.uname || ""
  const face = user.face || ""
  if (!mid) {
    // Only the signed-in header avatar, never an uploader or commenter link.
    const link = document.querySelector(
      '.header-entry-avatar[href*="space.bilibili.com/"],' +
        ' .header-avatar-wrap a[href*="space.bilibili.com/"],' +
        ' .bili-header a[href*="space.bilibili.com/"]',
    )
    if (link) {
      const match = (link.getAttribute("href") || "").match(/space\.bilibili\.com\/(\d+)/)
      if (match) mid = match[1]
    }
  }
  const guestEntry = document.querySelector(
    '.header-login-entry, .header-entry-login, a[href*="passport.bilibili.com/login"]',
  )
  const stateSaysGuest =
    !!stateUser && typeof stateUser === "object" && Object.keys(stateUser).length === 0
  out.identity = {
    mid: String(mid).slice(0, 32),
    name: String(name).slice(0, 120),
    face: String(face).slice(0, 2048),
    ready: !!mid || stateSaysGuest || !!guestEntry,
  }

  if (host === "search.bilibili.com" && (path === "/video" || path.startsWith("/video/"))) {
    out.kind = "search"
    const content =
      document.querySelector(".search-content .search-page-wrapper") ||
      document.querySelector(".search-content")
    out.search = { ready: !!content && content.children.length > 0 }
    return JSON.stringify(out)
  }

  if ((host === "www.bilibili.com" || host === "m.bilibili.com") && path.startsWith("/video/")) {
    out.kind = "watch"
    const data = state.videoData || {}
    const parts = Array.isArray(data.pages)
      ? data.pages.slice(0, 500).map(page => ({
          cid: page.cid != null ? String(page.cid) : "",
          page: Number(page.page) || 0,
          title: String(page.part || "").slice(0, 300),
          duration: Number(page.duration) || 0,
        }))
      : []
    const video =
      document.querySelector("#bilibili-player video") ||
      document.querySelector(".bpx-player-video-wrap video") ||
      document.querySelector("#playerWrap video") ||
      document.querySelector("video")
    if (!window.__starfolioVideo) {
      window.__starfolioVideo = {
        events: [],
        video: null,
        escapeInstalled: false,
        escape: false,
      }
    }
    const root = window.__starfolioVideo
    if (video && root.video !== video) {
      root.video = video
      root.events.length = 0
      const push = type => {
        if (root.events.length < 50) {
          root.events.push({
            type,
            at: Number.isFinite(video.currentTime) ? video.currentTime : 0,
            t: Date.now(),
          })
        }
      }
      const events = [
        "play",
        "playing",
        "pause",
        "seeked",
        "ended",
        "ratechange",
        "volumechange",
        "loadedmetadata",
      ]
      for (const type of events) {
        video.addEventListener(type, () => push(type), true)
      }
    }
    if (!root.escapeInstalled) {
      root.escapeInstalled = true
      window.addEventListener(
        "keydown",
        event => {
          if (event.key === "Escape") root.escape = true
        },
        true,
      )
    }
    const seekable = video?.seekable?.length
      ? [Number(video.seekable.start(0)), Number(video.seekable.end(video.seekable.length - 1))]
      : null
    const p = Number(state.p) || Number(new URLSearchParams(location.search).get("p")) || 1
    const currentPart = parts.find(part => part.page === p)
    out.player = {
      ready: !!video && video.readyState >= 1,
      bvid: data.bvid || "",
      p,
      cid: currentPart?.cid || (data.cid != null ? String(data.cid) : ""),
      title: String(data.title || document.title || "").slice(0, 300),
      author: String(data.owner?.name || "").slice(0, 120),
      cover: data.pic || "",
      position: video && Number.isFinite(video.currentTime) ? video.currentTime : 0,
      duration:
        video && Number.isFinite(video.duration) ? video.duration : Number(data.duration) || 0,
      paused: video ? !!video.paused : true,
      ended: video ? !!video.ended : false,
      rate: video && Number.isFinite(video.playbackRate) ? video.playbackRate : 1,
      volume: video && Number.isFinite(video.volume) ? video.volume : 1,
      seekable,
      parts,
      events: root.events.splice(0, 50),
    }
    out.escape = !!root.escape
    root.escape = false
    return JSON.stringify(out)
  }

  if (host === "www.bilibili.com" && path.startsWith("/blackboard/")) {
    out.kind = "challenge"
    return JSON.stringify(out)
  }

  if (host === "passport.bilibili.com") {
    out.kind = "login"
    return JSON.stringify(out)
  }

  return JSON.stringify(out)
})()
