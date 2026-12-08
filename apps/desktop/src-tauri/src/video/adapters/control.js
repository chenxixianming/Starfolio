// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

;(() => {
  if (location.hostname !== "www.bilibili.com" && location.hostname !== "m.bilibili.com") {
    return false
  }
  if (!location.pathname.startsWith("/video/")) return false
  const action = __STARFOLIO_ACTION__
  const video =
    document.querySelector("#bilibili-player video") ||
    document.querySelector(".bpx-player-video-wrap video") ||
    document.querySelector("#playerWrap video") ||
    document.querySelector("video")
  if (!video) return false
  const clamp = time => {
    const max = Number.isFinite(video.duration) && video.duration > 0 ? video.duration - 0.05 : time
    return Math.max(0, Math.min(max, Number(time) || 0))
  }
  switch (action.type) {
    case "play":
      video.play().catch(() => {})
      return true
    case "pause":
      video.pause()
      return true
    case "seekBy":
      video.currentTime = clamp(video.currentTime + Number(action.seconds))
      return true
    case "seekTo":
      video.currentTime = clamp(action.seconds)
      return true
    case "rate":
      video.playbackRate = Number(action.value)
      return true
    case "volume":
      video.volume = Math.max(0, Math.min(1, Number(action.value)))
      video.muted = video.volume === 0
      return true
    default:
      return false
  }
})()
