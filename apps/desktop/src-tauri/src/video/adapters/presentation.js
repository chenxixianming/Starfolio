// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

;(() => {
  const id = "starfolio-video-presentation"
  const existing = document.getElementById(id)
  if (existing) existing.remove()
  const style = document.createElement("style")
  style.id = id
  style.textContent = `
    html, body { background: #000 !important; }
    .bili-header, .search-header, .search-tabs,
    .side-buttons-container, .fixed-sidenav-storage-item,
    .mini-player-window, .ad-report, .recommend-list,
    .recommend-list-v1, .pop-live-small-mode, .video-toolbar-container,
    #arc_toolbar_report, .right-container, #comment, .comment-container
    { display: none !important; }
    .search-content { padding-top: 0 !important; }
    .search-page-wrapper { margin: 0 !important; }
    .left-container { width: 100% !important; max-width: none !important; }
    #playerWrap, .player-wrap, #bilibili-player { width: 100% !important; }
  `
  document.documentElement.appendChild(style)
})()
