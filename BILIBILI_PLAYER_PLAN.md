# Starfolio | Bilibili guide player

Implementation handoff for DeepSeek. Baseline: Starfolio 0.7.4, commit `96dcc88`, 2026-12-08.
Target: the proposed 0.8.0 feature. This document describes planned work. No playback, authentication or platform test has passed merely because it appears here.

**Owner scope update: Windows only. Ship Chinese UI only for this feature.** No Debian implementation, Linux build/test milestone or English translation work. This handoff uses English because the repository guard restricts CJK text in root documents. All new user-facing copy must be Simplified Chinese. Preserve existing behavior outside this feature.

## 1. Product contract

Build **Option C**, a Bilibili-only guide viewer inside the existing Starfolio desktop window. Keep Starfolio navigation, search, history and controls local. Use Bilibili's own pages for authentication, search results and video delivery. The user must be able to play the game while following a guide, then return to the same part and time on a later launch.

| Required behavior      | Acceptance condition                                                                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One application window | Search and playback occupy the content area of the existing main window. No browser launch, detached player, fake overlay window or second taskbar entry during normal use. The only optional separate window is a temporary official login dialog. |
| Official sign-in       | Offer both QR and username/password through the official UI, including verification challenges. A successful login is usable for search and playback after reopening the page.                                                                      |
| Video-only search      | Guide searches always target Bilibili videos, regardless of the app locale. No mixed search, live, user, article, ad destination, general URL entry or YouTube fallback in this flow.                                                               |
| Local viewing history  | Include actual plays in this installation only. Do not import Bilibili cloud history, browser activity, searches or previews. Keep users separate.                                                                                                  |
| Resume                 | Restore the exact video, part and saved time. Reopening a guide must not silently jump to the cloud position or a different part.                                                                                                                   |
| Platforms              | Windows 11 normal and existing always-on-top mini modes. Guides work without device linking, a running game or imported game data.                                                                                                                  |
| Switching layouts      | Keep the same player and media session during normal/mini transitions. Preserve position, paused/playing state, rate and volume.                                                                                                                    |

**Proposed defaults** are guest viewing where the site permits it, a five-second checkpoint interval, pause on leaving Guides, and no background audio. These can be adjusted independently of the product contract. Bilibili may still record activity on its own service. Explain that distinction in the UI. Clearing local history does not clear the website's data.

Exclude stream extraction, unofficial login clients, content downloads, scraping a catalog, bypassing restrictions, third-party proxy services, cloud sync, bookmarks and new recommendation feeds. No Python sidecar or additional server. Do not change the release version, publish artifacts or modify the device-link protocol as part of this handoff.

## 2. First milestone: prove the architecture

Do these experiments before polishing the UI. Record Windows build, scaling, WebView2 runtime version, test result and a redacted failure description for each. Use a development build and a disposable profile. The account holder completes live login. Never put credentials, QR images or session tokens in test reports.

### P0-A. Host window and native placement

- [x] Compare the working tree with the baseline. Inspect `Cargo.toml`, `Cargo.lock`, `apps/desktop/src-tauri/{tauri.conf.json,capabilities/}` and existing UI shells. Preserve unrelated changes. Baseline versions are Tauri 2.12.5, tauri-runtime-wry 2.12.3 and wry 0.57.2.
- [ ] Prove a visible, clickable native child inside a measured placeholder. Start with local test content. Verify resize, hide, show, focus, keyboard input, navigation, destruction and recreation before loading a remote origin. Keep one main native window.
- [x] Tauri's desktop `Window::add_child` requires the `unstable` Cargo feature. The workspace currently enables `tray-icon`. Prefer enabling it only on the Windows target in the desktop manifest using the workspace dependency. Preserve existing features and confirm the resolved feature set with Cargo. Check the lockfile diff. Use an async command and the documented threading model. Windows can deadlock when creating a WebView in a synchronous command or event handler. Never hold a state mutex across creation, evaluation callbacks, UI dispatch or database I/O.
- [x] **Fix main-window lookup before adding a child.** In the locked Tauri source, `Manager::get_webview_window("main")` checks `Window::is_webview_window()`, which requires all attached WebView labels to match the window label. A differently named child breaks that assumption. Audit every call with `git grep -n get_webview_window -- apps/desktop/src-tauri`. Use `get_window("main")` for native operations and `get_webview("main")` for the trusted renderer. Adapt helper signatures. Keep startup-only decorum setup before creating children. Check plugin and command parameters that implicitly expect a single WebviewWindow.
- [ ] Test `win/mini.rs`, `win.rs`, `background.rs`, `data_location.rs`, `hutao.rs`, `wishes.rs` and the Windows entry point with a live child. Verify tray restore, notification navigation, second launch, original title-bar actions and native dialogs. The main renderer must still cover the full client area.

### P0-B. Official pages and progress

- [ ] Establish a dedicated persistent web profile. Verify QR and password login, challenge rendering, cancellation, restart, expiry and logout. Confirm that all guide surfaces see the same identity. Prefer in-place login in the guide child if a separate dialog cannot share the profile. Do not use the user's external browser profile.
- [ ] Open the official search UI and select its **video** category. Verify the current route, redirects, pagination, empty results and links opening new tabs. Candidate route: `https://search.bilibili.com/video?keyword=...`. Confirm it live before relying on it. The existing `/all` route does not meet this requirement.
- [ ] Load a public single-part video and a multi-part guide as top-level official video pages. Determine whether the active media element, part identity, duration, seekable ranges, playback state, rate, end and seek operations are accessible. Verify actual audio, video and seeking on Windows. Test quality options under an entitled account without promising any specific resolution.
- [ ] Prove a complete resume cycle. Play part 2, seek to 90 seconds, pause, relaunch and resume. Test again after changing the site's own saved position elsewhere. Verify local position wins and switching parts never writes the previous position into the next part.
- [ ] Prove switching normal/mini does not navigate or recreate the player. Log only a session generation number, load count and timing in development. Verify the controls remain clickable after switching back.
- [ ] Validate a remote page cannot call application commands, access local protocols or receive private events. Use a controlled local test origin in test builds only.

**Decision rule.** Advance once the Windows prototype passes. If playback, identity, isolation or progress cannot be proven, document the exact failure and continue independent work. Keep incomplete functionality visibly unavailable. A separate playback window, mixed search, an iframe with no progress feedback or recording clicks as views does not satisfy the contract. A change to that contract needs the owner's decision.

## 3. Implementation map

Paths below are relative to `apps/desktop/` unless a repository path is identified. Suggested new module names may be adapted to project conventions.

| Area                  | Files and responsibility                                                                                                                                                                                                                                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation            | `src/lib/route.ts` adds the `video` page key. `src/app/route.ts` adds Guides before Settings. Register in `src/app/App.tsx`, `src/app/AppShell.tsx` (NAV_ICONS) and `src/app/MiniShell.tsx`. Use the existing hash router.                                                                                                    |
| Trusted UI            | `src/features/video/{VideoPage,VideoSearch,VideoHistory,PlayerSlot,MiniPlayer}.tsx` for the shell, measured native area, local lists and controls. Reuse HeroUI, Lucide, theme variables and accessibility conventions.                                                                                                       |
| State                 | `src/stores/videoStore.ts` for view, query, selection, return context and status. Keep the session coordinator above the AppShell/MiniShell conditional. Reuse `src/stores/miniStore.ts`.                                                                                                                                     |
| Typed IPC             | `src/lib/backend/video.ts` uses `src/lib/backend/shared.ts`. Keep existing error handling and typed payloads. Put new strings in a dedicated `src/i18n/zh/video.ts` module. Reuse that single dictionary for Guides in any locale. Avoid adding required keys to the shared English dictionary or changing the global locale. |
| Existing entry points | `src/features/collection/SeriesCard.tsx` and `AnecdoteBody.tsx` currently call `openVideoSearch`. Route these actions through a shared internal guide-search helper. Preserve the existing keyword builders and the previous behavior outside Windows.                                                                        |
| Runtime               | `src-tauri/src/video/{mod,host,session,navigation,player,history}.rs`. Keep selectors and fixed page scripts in versioned local adapter files. Keep the entire module behind `#[cfg(windows)]`.                                                                                                                               |
| Registration          | Declare the Windows module, register state and add commands only in the Windows builder in `src-tauri/src/main.rs`. Leave `receiver.rs` untouched.                                                                                                                                                                            |
| Window integration    | `src-tauri/src/{background.rs,win.rs,win/mini.rs}` for visibility, exit, DPI and mini state. Audit any other runtime use of the old main-window lookup.                                                                                                                                                                       |
| Policies              | Review the Windows-effective Tauri config, both capability files and `src-tauri/build.rs`. Preserve the main UI's CSP and existing startup hooks.                                                                                                                                                                             |

### Scope boundaries in shared code

- [x] Use the existing platform distinction in `src/lib/platform.ts`. On the receiver, omit the Guides nav item and its mini icon, reject a manual `#/video` route, skip mounting/listeners and retain the existing external search actions. Do not add a receiver command or a stub feature. Use a guarded lazy import if helpful. Cover the guard with a mocked frontend test.
- [x] Keep exhaustive PageKey maps type-safe. Check all uses of PAGES, route parsing and any saved page state. Keep English resources intact. If the existing UI language is English, only the new Guides surface uses Chinese copy. Do not introduce a language switch or change unrelated labels.
- [x] Preserve existing CSP and capabilities on other targets. If the main renderer permissions need to change, scope the effective policy by platform and avoid leaving a second, broader matching permission in place.

### Ownership and message contract

Rust owns web profiles, navigation, native handles, account scope, current media identity, writes and lifecycle. React owns local layout, user intent and rendering. The site owns credentials, video delivery, permissions, quality and verification. Treat all results from site scripts as untrusted data.

| Proposed trusted command                      | Input                                                                   | Result or effect                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `video_status`                                | none                                                                    | Current view state, public profile summary, playback capabilities and sanitized error |
| `video_login`, `video_logout`                 | none                                                                    | Open or focus official login, or sign out of the dedicated session                    |
| `video_search`                                | keyword, page                                                           | Open the verified video category and retain search context                            |
| `video_open`                                  | validated video ID, optional part, resume policy                        | Start a new generation and resolve the intended local checkpoint                      |
| `video_layout`                                | owner generation, layout revision, visibility, bounded client rectangle | Reposition or hide the existing child, ignore old revisions                           |
| `video_control`                               | generation and typed action                                             | Play, pause, seek by seconds, set rate/volume, select a known part, toggle fullscreen |
| `video_leave`                                 | generation and reason                                                   | Pause, flush, hide or dispose according to lifecycle                                  |
| `video_history_list`                          | cursor, bounded limit, optional unfinished filter                       | Local page for the current account only                                               |
| `video_history_remove`, `video_history_clear` | scoped row/guide key or confirmed scope                                 | Delete current profile data and invalidate pending writes                             |

- [x] Restrict invocation to the trusted main renderer. Derive the caller from Tauri, never from a label supplied in the payload. Verify label, host window and local origin, including the configured dev origin only in development. No command accepts arbitrary JS, URL, filesystem path, cookie, SQL or account scope.
- [x] Emit typed status, media and history changes exclusively to the local main WebView. Use subscription cleanup and a status snapshot on mount. Separate the media generation from the layout revision so a resize cannot invalidate valid playback. Reject old callbacks after navigation, deletion, account switch or teardown.
- [x] Return stable error codes with localized recovery actions, for example LOGIN_EXPIRED, VERIFICATION_REQUIRED, SEARCH_UNAVAILABLE, MEDIA_UNAVAILABLE, PROGRESS_UNAVAILABLE, HOST_UNSUPPORTED and HISTORY_IO. Avoid sending raw errors, URLs or HTML to the UI.

## 4. UI and playback tasks

### P1. Trusted shell and placement

- [x] Implement Home, Results, Watching and History within `#/video`. Keep search text and login information out of the hash. Show a search box, profile/login action, Continue Watching and recent history. Empty, loading, offline, retry and signed-out states must be usable with no game account or snapshots.
- [ ] Preserve the existing left rail. In normal mode put the player in a responsive 16:9 area and parts on the right. Collapse the list into a separate in-page view when narrow. Default window is 1280 x 800, minimum 900 x 600. Keep controls, error notices and the Back action reachable.
- [ ] Give the child a real, unobstructed rectangle. Measure `getBoundingClientRect()` with ResizeObserver, viewport changes, scroll, transitions and monitor/DPI changes. Batch updates once per frame, deduplicate identical boxes and use the latest revision. Convert CSS pixels to client coordinates once, accounting for WebView zoom and scale. Clamp to client bounds. Hide for zero size, stale owner, clipping or inactive page.
- [ ] Native child surfaces can cover DOM overlays regardless of z-index. Reserve space outside the child for controls, move overlapping menus to a separate panel or temporarily hide the child during dialogs. Handle global dialogs, toast placement, dropdowns, drag regions, focus return, keyboard shortcuts and Escape. Never cover login verification or entitlement notices.
- [ ] AppShell retains up to three pages with React Activity and transitions. App.tsx swaps entire shells on mini changes. Use a stable coordinator and explicit current-route state. Detach an obsolete slot without tearing down the active native player. Test StrictMode, rapid switches, outgoing animations and late layout callbacks.
- [ ] Windows mini mode uses 690 x 400 logical pixels. Keep the 50 px rail, 640 x 360 video and 640 x 40 local controls. Give `video` an unscaled branch like `planner`. Move the existing top drag strip and restore affordance outside the video hit area. Verify the extra rail icon fits at 400 px. Include back/forward 10 s, play/pause, rate, parts, restore and a drag handle. Keep search and history accessible in mini mode.
- [ ] Fullscreen stays in the same window. Temporarily hide chrome, save the previous layout and always-on-top state, then restore on Escape. Avoid reloading media. Preserve normal dimensions, maximized state and monitor position on leaving mini mode.

### P2. Official sign-in, search and origin boundaries

- [ ] Create the dedicated WebView2 profile lazily under an app-private per-user local directory. Use the same profile for login, search and playback, separate from the trusted UI. Verify persistence under the installed and portable builds. Keep cookies and cache out of movable game data, exports, sync and logs.
- [ ] For sign-in use the [official login page](https://passport.bilibili.com/login) or the official site's own login action. Display the official origin clearly. Leave password fields, QR generation, challenges and renewal entirely to the site. No injected form observers, password handling, cookie export, access-token storage or clipboard capture. Never apply the playback adapter on login pages.
- [ ] Allow only one login dialog. Cancel returns to the same query or video with no phantom login. Verify success from a stable signed-in account marker on an official page, then close the dialog and update the local avatar/name if available. Recheck after redirects, return from login and account changes. Avoid treating a closed dialog as success. Recreate stale pages only when necessary.
- [ ] Use a stable public Bilibili member ID for identity when verified. Names and avatars can change. Model unknown, guest and signed-in separately. While identity is unresolved, withhold previous lists and writes. On account change pause and flush the old generation under its old scope, clear in-memory rows and load the new scope. Do not merge guest history automatically. On sign-out clear only the dedicated site session and verify logout after restart. Never clear the main WebView's storage.
- [ ] Implement a single navigation policy for top-level loads, redirections and new-window requests. Build URLs in Rust with URL encoding. Start with exact HTTPS hosts and verified paths for search, official video viewing and login. Add challenge routes only as observed and needed. Separate top-level navigation from CDN subresource loading. Reject credentials in URLs, unexpected ports, deceptive suffixes, local origins, custom protocols, file/data/javascript schemes, arbitrary redirects and downloads. Route allowed video popups back into the same child.
- [ ] Audit `capabilities/default.json` and `windows.json`. Matching a window label can cover all its WebViews. Prefer a trusted `webviews: ["main"]` scope without a broad matching windows entry for main-only rights. Do not grant remote IPC. Verify restrictions for application commands, global Tauri exposure, local icon protocols and existing broadcast events. Scope sensitive broadcasts to the main renderer if necessary. Confirm trusted title-bar and decorum actions still work.
- [ ] Submit a trimmed keyword (suggested limit 200 characters) on Enter or Search, handling Chinese IME composition. Encode once. Do not parse arbitrary URLs. Guard empty input, repeated requests, stale results and special characters. Preserve page, scroll and query when returning from a video.
- [ ] Render only the official video results area. Hide non-video tabs, site navigation and unrelated panels with a narrowly scoped presentation adapter. Validate each selectable destination as an ordinary video. Reject unsupported destinations even if activated by keyboard or a site script. Guard SPA route changes as well as navigation callbacks. If page structure is unrecognized, hide the child, show a retry action and keep local history accessible. Do not expose unrestricted browsing.
- [ ] Connect the two collection actions through the same internal search entry. Preserve the original title-derived keyword, collection subroute, selected item, scroll and filters. Back from playback returns to results, then to the originating page. Preserve the old external helper for unaffected call sites. Do not change its existing tests to mask regressions.

### P3. Player and session lifecycle

- [ ] Load the official watch page as the top-level child document. Use site-supported playback, subtitles when available, quality, volume, speed and danmaku controls. Keep part selection available for multi-part guides. Hide surrounding comments, unrelated links and recommendations without bypassing site restrictions. Do not cut off native menus or stretch the image.
- [ ] Keep site-specific DOM logic in one adapter with a small contract: detect the active main video, read public metadata, enumerate parts, sample playback, issue bounded controls, and detach. Verify the actual top-level origin and path in Rust and inside every script. Avoid previews, ads, hidden old elements and unrelated media. Treat live page structure as an assumption to test, never a public API guarantee.
- [ ] Prefer host-initiated fixed scripts through `Webview::eval_with_callback`. Install local observers for playing, pause, seeked, ended, part changes and media element replacement. Keep a small bounded queue of transition snapshots in the adapter. Drain it from Rust, for example every 500-1000 ms while active, with one outstanding request, a timeout and a generation check. Capture the last sample before controlled navigation. Do not expose a general message bridge or poll a network endpoint for progress.
- [ ] Parse a small versioned response. Bound text sizes, IDs and part counts. Reject invalid numbers, impossible positions, stale IDs, HTML and untrusted link targets. Render text as text. If remote cover/avatar loading is needed, use narrowly validated HTTPS image origins with size and type limits or placeholders. Do not widen the main CSP to arbitrary remote content.
- [ ] Track the selected BVID, stable CID if available, 1-based part index, part title and active media. Resolve a collection of separate BVIDs independently. Refresh mappings when parts change. Do not assume the first video element, a stable selector or one page load per part. Rebind once on SPA changes and remove listeners and timers on teardown.
- [ ] Keep one active playing child. Prefer reusing one child for search and watch, restoring results from saved search context. On genuine route exit, minimize or hide-to-tray, pause, persist and hide. On return remain paused until requested. Switching normal/mini only changes geometry. Ordinary focus loss when the user clicks the game must **not** pause the video.
- [ ] On shutdown use a bounded flush of the last good sample before exit. If WebView2 crashes, preserve local data and offer a controlled reload. Stop polling when inactive and release idle resources. Never keep hidden audio playing or spawn duplicate children.
- [ ] Handle network loss, removed or private video, verification, region or subscriber restrictions, incompatible page layout and missing playback events. Show a specific Chinese message and a safe retry or Back action. Keep the last valid checkpoint. Never silently downgrade to click history or claim success without observing playback.

## 5. P4. Local data and resume

Use the existing rusqlite dependency. Store a separate `video_history.db` under a stable per-user app-local video directory, outside the WebView cache. Check Windows portable mode and custom data location behavior. Keep history out of all game snapshot, account deletion, server replication, migration/export and device-link payloads. Clearing the web profile must not erase this database. Do not duplicate authentication data.

Suggested schema, expressed as a data contract. Use schema versioning and transactional migrations. Back up or preserve an incompatible database on failure. Never reset game storage to recover video history.

| Column                               | Type and meaning                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| account_key                          | TEXT, app-local guest key or verified Bilibili account scope. Never a Genshin UID.                   |
| bvid, part_key                       | TEXT, validated BVID plus stable `cid:<id>` or provisional `p:<index>` when confirmed CID is missing |
| cid, page_no                         | Optional numeric ID as text and positive 1-based part number                                         |
| title, part_title, author, cover_url | Bounded public metadata, optional when missing. Strip tracking parameters.                           |
| position_ms, duration_ms             | Nonnegative integer milliseconds. Unknown duration is nullable.                                      |
| completed                            | Integer boolean, set on a verified end event. Explicit replay can reopen the part.                   |
| watched_at_ms                        | UTC epoch milliseconds from the host for recency, independent of site time                           |

- [x] Primary key `(account_key, bvid, part_key)`. Index `(account_key, watched_at_ms DESC, bvid, part_key)`. Use parameterized queries and a serialized writer. Run disk operations off the UI thread. Include account scope in every query, update and deletion.
- [ ] Promote provisional part keys atomically when identity is confirmed. On collision keep the newest verified playback sample. Do not guess a saved part after reordering. Prefer a verified matching CID, otherwise offer part selection if ambiguous. Keep old progress when a video disappears.
- [ ] Create a record only after the chosen main video actually plays and advances. Exclude search previews, failed loads, mere clicks, loading metadata and programmatic resume seeks. If multiple parts play, store each separately. History groups by BVID with the latest played part on top. Continue Watching uses the latest played part of each guide only if unfinished. Let users inspect earlier parts and restart completed ones.
- [ ] While advancing, checkpoint at least every five seconds. Save on pause, confirmed seek, part switch, video change, leave, tray hide and exit. Use the old identity for the outgoing sample. Reject out-of-order callbacks by generation and sequence, not by largest position. Deliberate rewind must survive. Limit writes on repeated unchanged samples.
- [ ] Resume in this order: resolve the local row, open the correct part, verify actual identity, wait for metadata and seekable ranges, then seek to the saved time with a duration clamp. Suppress early zeroes and site auto-resume writes until verification. Confirm observed position within two seconds of target. Retry once if a late site restore overrides it. If blocked, show a manual resume control with the saved time. Preserve the checkpoint until successful or explicitly restarted.
- [ ] Add individual removal, per-guide removal if grouped, and confirmed clear for the current scope. Explain local-only effects. Invalidate pending saves before deleting. Suppress recreation of a deleted active item until a new intentional play session. Verify pending callbacks cannot resurrect cleared rows.
- [ ] If storage fails, let playback continue with a visible unsaved-progress warning. Provide retry and keep the last known valid row. Do not log viewing titles, search terms, profile identifiers, credentials or signed URLs.

## 6. P5. Verification and delivery checklist

### Automated coverage

- [ ] Rust unit tests with temporary storage: migration, reopen, upsert, per-user isolation, same video with multiple parts, missing CID promotion, rewind, ended/replay, ordering, deletion races, corruption and write failure.
- [ ] Rust policy tests: URL construction with Unicode and reserved characters, spoofed domains, redirects, popup routing, local schemes, malformed samples, input bounds, old generations and untrusted callers.
- [ ] Vitest with synthetic fixtures: route guards, Chinese IME, empty results, loading/errors, back stack, local history filters, keyboard access, mini remount, hidden Activity, stale rectangles, modal occlusion, account switch and async cleanup. Test the adapter against synthetic DOM changes without a live account or network.
- [x] Keep production secrets, actual login screenshots, private history, raw site HTML and captured account traffic out of fixtures. Follow repository SPDX and CJK rules.

### Windows commands

Run from the repository root with the pinned Rust toolchain, Node and pnpm. Inspect the existing workflows before changing dependencies. If intentional manifest changes require a lockfile update, review it first, then run locked checks. Use the existing development data generation step when necessary.

```powershell
pnpm install --frozen-lockfile
cargo xtask gen-data
pnpm --filter @starfolio/desktop typecheck
pnpm --filter @starfolio/desktop test
pnpm --filter @starfolio/desktop build
cargo check --locked -p starfolio
cargo test --locked -p starfolio video::
cargo xtask ci guard
cargo xtask ci fmt
cargo xtask ci frontend
cargo xtask ci clippy
cargo xtask ci test
pnpm --filter @starfolio/desktop tauri dev
```

The dev command is interactive. For installed-build verification use the existing Windows workflow's prerequisites and packaging steps, including `cargo xtask pack` when required, then `pnpm --filter @starfolio/desktop tauri build --bundles nsis`. Test locally without publishing. Run applicable dependency checks if dependencies changed. Report missing tools or unavailable network separately from test failures.

### Manual Windows acceptance

Replace each empty box only after a Windows run. Record the build and outcome next to the corresponding ID. Automated compilation alone cannot verify the site.

| ID  | Test                                                                           | Expected result                                                                                                                |
| --- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| W01 | Fresh launch, no linked device or game, open Guides                            | No site traffic before first use. One embedded content area, working Chinese UI and guest state.                               |
| W02 | QR login, restart, logout, password login, cancel and expiry                   | Both methods work with official verification. Session persists as allowed. No wrong-account history or leaked secrets.         |
| W03 | Search a Chinese guide, paginate, click a video, go back                       | Only Bilibili videos, no escaped popups. Query, page and scroll survive. Both collection shortcuts work.                       |
| W04 | Open without playing, hover preview, play elsewhere, play in Guides            | Only actual in-app playback adds local rows. The website may maintain its own history.                                         |
| W05 | Part 2 at 90 s, pause, restart, change cloud progress, resume                  | Correct part and local time within 2 s. Seek backwards, switch parts and verify independent checkpoints.                       |
| W06 | Play, pause, change rate and toggle mini ten times                             | Same player and load count, no reset, duplicate audio or pause on game focus. 640 x 360 picture, controls and rail accessible. |
| W07 | Resize, maximize, fullscreen, Escape, 100/125/150% DPI and mixed monitors      | Correct image, hit targets, title bar and restored window. No child over a dialog or unrelated page.                           |
| W08 | Close to tray, restore, relaunch a second instance, minimize and quit          | No background sound. Main window can be found, shown and focused. Last valid progress is retained.                             |
| W09 | Kill a test instance during steady playback, relaunch                          | Last persisted checkpoint is usable. Target loss is one five-second interval plus sampling and scheduling latency.             |
| W10 | Delete active row, clear history, change Bilibili account, change game UID     | No stale row returns. No cross-account bleed. Changing game UID has no effect.                                                 |
| W11 | Disconnect, deny playback, remove media node, simulate hostile navigation      | Clear recovery state, no fabricated progress, arbitrary IPC, external browser or access to game data.                          |
| W12 | Open planner, collection, import dialog, sync and notifications after watching | Existing functions remain usable. No profile/history data in linked-device payloads, diagnostics or game exports.              |

### Completion report for the owner

- [x] Supply a short Chinese summary of the actual behavior, changed files, dependency and permission changes, data location and cleanup steps.
- [x] Report each command and W01-W12 as passed, failed or untested. Include Windows and WebView2 versions. State any unresolved limitations or deviations. Use redacted evidence only.
- [x] Confirm scope remained Windows-only with Chinese feature copy. No release, tag, push, receiver feature or English localization work is implied by this plan.
- [x] Document rollback: disable the entry, stop timers and dispose of guide children, restore original search actions and main-only permissions, preserve local history unless the owner requests deletion.

## 7. References and maintenance notes

- [Tauri 2.12.5 Window::add_child](https://docs.rs/tauri/2.12.5/tauri/window/struct.Window.html#method.add_child) covers the feature flag, coordinates and Windows deadlock warning.
- [Tauri Webview](https://docs.rs/tauri/2.12.5/tauri/webview/struct.Webview.html) and [WebviewBuilder](https://docs.rs/tauri/2.12.5/tauri/webview/struct.WebviewBuilder.html) describe evaluation callbacks, geometry, profile and navigation hooks. Inspect the locked source again after any upgrade.
- [Tauri capability matching](https://v2.tauri.app/reference/acl/capability/#windows) and [remote access](https://v2.tauri.app/security/capabilities/#remote-api-access) explain why the main window and its children need separate review.
- [Bilibili official player](https://player.bilibili.com/) documents start time and part parameters, without a documented full progress callback contract. Do not treat an iframe as a verified substitute.
- [Bilibili Open Platform](https://open.bilibili.com/doc/) is the place to check for newly supported official integrations. Review current platform terms before distribution. Keep page adapters replaceable and surface a clear error if a site change breaks detection.
- [API collection archive](https://github.com/SocialSisterYi/bilibili-API-collect) and [Python project archive](https://github.com/Nemo2011/bilibili-api) explain why this design avoids depending on those projects.

## 8. Implementation status (2026-12-08, Linux development host)

This section records what was actually run. It is not a substitute for the Windows acceptance table. The development host is Debian x86_64; no Windows/WebView2 runtime is available, so P0-B live checks and W01-W12 remain untested.

### Checks run

| Command                                                                                   | Result                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @starfolio/desktop typecheck`                                              | Passed.                                                                                                                                                                                               |
| `pnpm --filter @starfolio/desktop test`                                                   | Passed: 101 files, 857 tests.                                                                                                                                                                         |
| `pnpm --filter @starfolio/desktop build`                                                  | Passed.                                                                                                                                                                                               |
| `pnpm exec biome check --colors=off .`                                                    | Passed: 484 files.                                                                                                                                                                                    |
| `cargo fmt --all --check`                                                                 | Passed.                                                                                                                                                                                               |
| `cargo metadata --locked --no-deps --format-version 1`                                    | Passed.                                                                                                                                                                                               |
| `./target/debug/xtask guard`                                                              | Passed: 645 files.                                                                                                                                                                                    |
| `cargo test --ignore-rust-version -p starfolio video::`                                   | Passed: 18 tests (history, navigation, adapter parsing, identity and controls).                                                                                                                       |
| `cargo check --locked --ignore-rust-version -p starfolio --target x86_64-pc-windows-msvc` | Not completed on this host: the MSVC C toolchain/SDK is absent (`lib.exe`, then `assert.h` while building `ring`). This is a local tooling limit, not a Rust error report. Use the Windows CI runner. |
| `pnpm --filter @starfolio/desktop tauri dev` / installed-build test                       | Not run: no Windows desktop or WebView2 on the development host.                                                                                                                                      |

Manual acceptance: W01, W02, W03, W04, W05, W06, W07, W08, W09, W10, W11 and W12 are all **untested** on this host because no Windows/WebView2 runtime is available. They must be run on the Windows test machine before the feature is treated as accepted.

The local Rust command used 1.99.0 with `--ignore-rust-version` because the pinned 1.100.0 toolchain is not installed here. Linux WebKitGTK `.pc` shims were created outside the repository only to compile the Tauri test harness; they are not project changes. Windows CI must use the pinned 1.100.0 toolchain.

### Actual behavior implemented

- A new `#/video` Guides page in the main window with local search, Home/Continue Watching/recent history, Results, Watching, History and in-place official login.
- One native child webview labelled `video` inside the `main` window. The child loads official Bilibili video search (`https://search.bilibili.com/video`), official watch pages (`https://www.bilibili.com/video/<BVID>/?p=N`) and the official login page. It has its own persistent WebView2 profile.
- Navigation is limited to exact HTTPS Bilibili hosts and the search, watch and login paths; popups are routed into the same child; downloads and unsupported destinations are rejected. No remote capability or IPC is granted to the child.
- A local SQLite history under the app-local video directory, scoped by guest or Bilibili member ID, with part keys, checkpoints, completed/replay, deletion and clearing. Resume targets a saved part and time and verifies the observed position before accepting it.
- Collection "video guide" shortcuts open the internal Guides search on Windows; the Linux receiver keeps the previous external search helper. The feature copy stays Chinese in every app locale.
- Existing application events are emitted only to the trusted `main` webview. The capability files now scope the main renderer by `webviews: ["main"]` instead of the broad `windows: ["main"]`.

### Data location and cleanup

- History database: `%LOCALAPPDATA%\io.github.chenxixianming.starfolio-video\video_history.db` (a sibling of the app-local folder, so a game-data move does not carry or orphan it; portable builds keep the sibling inside the portable tree).
- Bilibili profile: `...\io.github.chenxixianming.starfolio-video\webview` (cookies and cache only; separate from the trusted UI profile).
- Logout closes the child and deletes only the dedicated Bilibili profile. Deleting the `<identifier>-video` directory removes local history and the Bilibili profile; it does not touch Bilibili's cloud data. Game snapshots, exports, device-link payloads and the trusted WebView storage are separate.

### Unresolved limitations and deviations

- Windows P0-A/P0-B and W01-W12 are untested. No claim is made that playback, login, DPI placement, tray restore or mini switching passed.
- Fullscreen temporarily hides the AppShell chrome and lets the child fill the client area, but it does not call the OS fullscreen API; the previous always-on-top state is not saved across that toggle.
- A native child paints over React regardless of z-index. Local video errors use the in-page banner, but unrelated global toasts or sidebar popovers that extend into the child rectangle can be covered.
- On a fresh launch the Bilibili identity stays unknown until the first content page (search, watch or login) resolves it; Home history/Continue Watching is withheld until then, following the unknown-state rule.
- Logging in from an active watch session clears the media state at the identity boundary; the return navigation reloads the official watch page, and the site's own resume may apply instead of the local checkpoint. The login round-trip also reloads the search page, so its scroll position is not preserved (query and page are).
- Resume prefers a verified CID when the history row has one; otherwise it uses the 1-based part index, so reordered parts can remain ambiguous until the user picks a part.
- The video module is compiled on non-Windows hosts only for tests (`cfg(any(windows, test))`) and is not registered in the receiver. This is a testability deviation from "entire module behind cfg(windows)".
- No version bump, changelog entry, release, tag or push was made.

### Rollback

Remove the `video` page key, nav entry, page registration and mini branch; remove `src-tauri/src/video`, the video commands/state registration, and the `events` module if its scoping is not wanted; remove the Windows `tauri/unstable` target feature and the dev-dependency; restore `capabilities/default.json` and `windows.json` to `windows: ["main"]` if a broad scope is preferred; restore the collection imports to `openVideoSearch`. Delete the app-local `<identifier>-video` directory only if the owner asks to remove local history and the Bilibili profile. No release or device-link data is involved.

### Owner-requested Windows acceptance pre-release

After the implementation report, the owner asked for a test release to install on Windows. This test branch publishes `v0.7.5` as a **pre-release** on the stable identifier/product name so it can be installed over 0.7.4 with the same data. Stable 0.7.4 is unchanged and does not see the pre-release through `releases/latest`; the test installer must be installed once by hand. The test build checks the mutable `test-latest` pre-release asset for future test builds and the stable `releases/latest` asset for the eventual stable 0.8.0. No stable release, tag on `main`, or push of `main` is part of this test branch.
