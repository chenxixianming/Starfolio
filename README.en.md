<div align="center">

[简体中文](README.md) · **English**

<a href="https://github.com/chenxixianming/Starfolio/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/hero-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/hero-light.webp">
  <img src="assets/screenshots/en/hero-light.webp" alt="Starfolio: Stars as pages, keeping every journey on record. Live Windows Genshin sync, always-on-top Bilibili guide mini window with global hotkeys, and Debian LAN companion.">
</picture>
</a>

**[⬇️ Download Latest (Stable)](https://github.com/chenxixianming/Starfolio/releases/latest)** · **[🧪 Preview Builds (`test-latest`)](https://github.com/chenxixianming/Starfolio/releases/tag/test-latest)** · **[📋 Changelog](CHANGELOG.en.md)** · **[💬 Issues](https://github.com/chenxixianming/Starfolio/issues)**

Windows 10/11 (64-bit) · Debian (`.deb` LAN Receiver) · English / 简体中文 · MIT Open Source

</div>

---

## Key Capabilities

### 1. Live Auto Sync & Home Dashboard

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/showcase-sync-home-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/showcase-sync-home-light.webp">
  <img src="assets/screenshots/en/showcase-sync-home-light.webp" alt="Local packet capture pipeline and Home overview with 1s/5s/15s refresh, countdowns, and snapshot diffs">
</picture>

- **Configurable Capture Cadence**: Selectable `1s`, `5s`, or `15s` live refresh intervals (change logs still batch every 15s), with `Auto`, `pktmon`, `Compatible`, and `Npcap` capture backends plus automatic multi-account detection.
- **Redesigned Home Overview**: Combines daily/weekly/patch countdowns, today & all-time playtime, version event calendar bars, Original Resin / Commissions / Realm Currency, Spiral Abyss / Imaginarium Theater / Stygian Onslaught status, Mora formatted to 3 significant digits, and Intertwined/Acquaint Fate tiles.
- **Local Snapshot Retention**: Preserves full exports for the latest `100` snapshots per account; older snapshots compact to counts and currency totals, while diagnostic game packets are automatically pruned after `30 days`.

---

### 2. Built-in Bilibili Guide Player, Mini Mode & Global Hotkeys (Windows)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/showcase-guide-mini-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/showcase-guide-mini-light.webp">
  <img src="assets/screenshots/en/showcase-guide-mini-light.webp" alt="Built-in Bilibili guide player, 690x400 always-on-top Mini Mode, and elevated helper global shortcuts">
</picture>

- **Integrated Player**: Native Bilibili search cards and official QR/password sign-in inside the app, clean playback without danmaku input clutter, per-account per-BV part/timestamp resume, and automatic pause/resume when switching tabs.
- **Always-on-Top Mini Window (`690×400`)**: Floats over a borderless game with a compact `50 px` icon rail and unified translucent drag & restore controls at the bottom right; automatically collapses the episode drawer when entering Mini Mode.
- **In-Game Single-Key Controls** work when the game connection dot is **green**, a guide video is open and **Genshin Impact has focus**. The elevated sync helper intercepts the keys even when the game runs as Administrator. Keys work normally in other windows. Customize or disable them under **Settings → Video shortcuts**.

| Default Key | Action         | Notes                                         |
| :---------- | :------------- | :-------------------------------------------- |
| `Caps Lock` | Pause / Resume | Toggle video playback without alt-tabbing     |
| `←`         | Rewind 5s      | Replay narration or route steps               |
| `→`         | Forward 15s    | Skip travel segments                          |
| `↓`         | Next Episode   | Jump to the next part in multi-episode guides |

---

### 3. Wish Analytics, Progression Planner and Optimizer

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/showcase-wishes-planner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/showcase-wishes-planner-light.webp">
  <img src="assets/screenshots/en/showcase-wishes-planner-light.webp" alt="Wish analytics with Capturing Radiance and UIGF v4.2 alongside Planner with Mini Mode grid">
</picture>

- **Wish History & Forecast**: Banner-by-banner pity and Capturing Radiance counters, past banner history (including Chronicled Wish 5-stars), incremental or full record updates (plus wish URL import/export), `UIGF v2 / v3 / v4.2`, **Snap Hutao / Hutao Passport** imports, and pull probability simulation from your Primogems, Crystals, and Starglitter refund.
- With Windows auto sync on, wishes appear as temporary records until official history replaces them. UIGF exports and Device Link include official records only. Hide your nickname and UID before copying a share image or saving it as a PNG.
- **Progression Planner & Mini Grid**: Calculates character ascension, weapon, and talent deficits against your synced inventory with EXP books in Ascension, Mora split by purpose, priority-ordered craftable stock allocation, ready-to-upgrade indicators, and Today's Domains. Mini Mode collapses the summary rail into a **2-column, 5-materials-per-row** compact layout. You can manage multiple goals at once and import or export plans as JSON.
- **Character details** show friendship progress, wish records and stat bonuses from artifacts. The experimental **Optimizer** assigns artifacts by priority, estimates which ones are worth levelling and compares stats. Scores and recommendations are estimates.

---

### 4. Quests and Collections

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/showcase-collection-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/showcase-collection-light.webp">
  <img src="assets/screenshots/en/showcase-collection-light.webp" alt="Collection Hub covering Achievements, Travelers' Tales, Furnishing Sets, Spincrystals, and Cooking">
</picture>

- **Quests** show steps, prerequisites and associated achievements. Search character-specific quests by character name and check level and friendship requirements. Quest and achievement notes are saved per account.
- **Achievements** can be filtered by version and sorted by completion time. Counts update as you search. Unfinished hidden achievements are hidden by default.
- **Travelers' Tales**: Includes refresh mechanics, Stamp counters, hidden prerequisites, and region/character filters.
- **Furnishings and Fishing Exchange** show individual pieces, sets, blueprints and recipes. Filter for sets with Primogems to claim, copy furnishing names, check missing materials and see which fish you still need for each association.
- **Spincrystals & Cooking**: Searchable across regions/categories with one-click filter reset, proficiency tracking, specialty dishes, and recipe source guides.

---

### 5. Windows ↔ Debian LAN Link & Dual Update Channels

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/en/showcase-link-release-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/en/showcase-link-release-light.webp">
  <img src="assets/screenshots/en/showcase-link-release-light.webp" alt="Encrypted Windows to Debian LAN device link and Stable/Test dual update tracks">
</picture>

#### LAN Companion Workflow

Windows performs packet capture and game data packaging; Debian runs the native `.deb` viewer **without needing Genshin Impact installed**:

1. On Windows, pick an account with a snapshot under **Settings → Device sharing**, choose a live interval (`1s`, `5s`, or `15s`; `15s` default), verify your LAN IPv4:Port (e.g., `192.168.1.100:24880`), and click **Start sharing** (allow Windows Firewall on Private networks only).
2. Privately copy the full pairing invitation to Debian's Home or **Settings → Device sharing** and click **Connect** (never include invitations in screenshots, logs, or Issues).
3. Data transfers over an encrypted mutual-challenge TCP tunnel: reconnects push the latest snapshot and wishes, while planner and task edits made locally on Debian stay independent and never write back to Windows.
4. When a new game patch adds characters or materials, updating and opening Windows automatically sends a compressed data-only pack to Debian (restart Debian to apply). Stopping sharing on Windows revokes the pairing key immediately.

#### Dual Update Channels

- Switch between **Stable** and **Test** (`test-latest` pre-release channel) on the **About** page, with route speed probing and background updates.
- Test builds use `-alphaN` / `-betaN` suffixes and automatically upgrade whenever a newer Stable release ships.

---

## Download, Setup & Notes

Upgrading from 0.8.8 or a 0.8.9 alpha automatically updates the database and preserves your records. **If you may need to roll back**, go to Settings → Data → Open folder before upgrading, quit Starfolio completely and copy the whole folder. Older versions cannot open the upgraded database.

### Choosing a Package

Open the [Releases page](https://github.com/chenxixianming/Starfolio/releases/latest) and expand **Assets** (do not use the repository's green **Code** zip button; preview builds live under [`test-latest`](https://github.com/chenxixianming/Starfolio/releases/tag/test-latest)):

|               | Installer (recommended)               | Portable                                            |
| :------------ | :------------------------------------ | :-------------------------------------------------- |
| Asset         | `*_x64-setup.exe`                     | `*_x64-portable.zip`                                |
| Start         | Run installer; no admin rights needed | Extract all files, run `Starfolio.exe`              |
| Data location | User `AppData` (movable in Settings)  | `app-data` folder beside `Starfolio.exe`            |
| Updates       | Automatic in-app updates              | Automatic (folder must be writable)                 |
| Uninstall     | Windows **Settings → Apps**           | Disable helper auto-grant first, then delete folder |

### Requirements, Notices & Imports

- **Environment**: 64-bit Windows 10/11 with **Microsoft Edge WebView2 Runtime 113+** (older systems get a startup installer prompt); auto sync has so far been tested primarily with the mainland China PC client (mobile, cloud, and console clients cannot be synced directly).
- **Unsigned binary prompts**: Without a commercial signing certificate, browsers may prompt to **Keep anyway**, and Windows SmartScreen may ask for **More info → Run anyway** (after verifying the download came from this repository's Releases). Windows 11 with **Smart App Control** in enforcement mode blocks unsigned binaries.
- **Auto sync** reads game network traffic without requiring a HoYoLAB or miHoYo login. Auto sync and guide hotkeys for elevated games use a separate helper. Enabling automatic approval installs a copy under `Program Files` and creates a scheduled task. You can remove both under Settings → Auto sync. Wish links are stored per account in Windows Credential Manager and remain valid for up to 24 hours. Keep them private.
- **In-game actions are Windows-only and require separate confirmation.** Locating, locking, unlocking and equipping artifacts simulate mouse clicks and keystrokes, which can put your game account at risk. Run Starfolio as administrator manually, enable auto sync, use a 16:9 game window and disable HDR. Press Esc or right-click to stop. If you used these actions in 0.8.9 beta1 or beta2, check your weapon locks and artifact locks and stars in the game.
- **Tray & imports**: Closing the window minimizes to the tray by default (configurable to quit in Settings). Import Leyline `.json` files from [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture), or wish/planner/challenge history from **Snap Hutao** and **Hutao Passport** under **Settings → Data**.

---

## FAQ

<details>
<summary>How do I record a login or a commission reward problem?</summary>

1. Before starting the game, enable **Settings → Auto sync → Save full packet captures** and start auto sync. Recording is off by default. Starfolio remembers your choice after restart. If already in the game, re-enter from the title screen to include the next login.
2. Reproduce the problem, note the time, turn off recording and choose **Open capture folder**. Each recording goes to `recordings/<UTC time and random suffix>/login.pcapng` under the data directory. Files contain the game frames delivered to auto sync, including unrecognized messages. Missing frames cannot be recovered.
3. Files can contain account, session and network details. Starfolio keeps them local and excludes them from device sharing. **Never attach them to a public issue.** Recordings are separate from logs and snapshots. At 2 GiB total, recording stops without deleting old files. Move or remove unneeded files and toggle recording off and on to resume.

</details>

<details>
<summary>Auto sync stays at “Waiting to enter Teyvat” with a game accelerator or VPN?</summary>

1. Switch accelerator mode (routing, process, or TUN/adapter) and restart the game completely.
2. Switch **Settings → Auto sync → Reading method** to **Npcap**, install the official Npcap driver when prompted, then re-enter from the title screen.
3. Alternatively log in once without the accelerator, or open the log folder from **About** and attach the newest log (UIDs are excluded) to a GitHub [Issue](https://github.com/chenxixianming/Starfolio/issues).

</details>

<details>
<summary>Backups, missing challenge cards, and file verification</summary>

- **Backup & migration**: Open the data folder from **Settings → Data**, quit Starfolio, and copy/replace the folder.
- **Missing cards**: Auto sync only reads data sent by the game. For Stygian Onslaught records, open Battle Records Review in the game.
- **Verify downloads**: Run `Get-FileHash .\Starfolio*` in PowerShell against the Release `sha256`, or verify build provenance with `gh attestation verify file-name --repo chenxixianming/Starfolio` using [GitHub CLI](https://cli.github.com).

</details>

---

## Building from Source (Developers)

### Windows Desktop Client

Requirements: Windows 10/11 x64, Rust stable (`1.100.0`+), Node.js 24, `pnpm`, `cargo-deny`, and `7-Zip`.

```sh
pnpm install --frozen-lockfile   # installs dependencies & Git hooks
cargo xtask gen-data             # generates game data tables & UI font (not in git)
cargo xtask pack                 # builds Windows capture pack
cargo xtask check                # runs all CI checks
pnpm --filter @starfolio/desktop tauri dev
```

Installer bundles: `pnpm --filter @starfolio/desktop tauri build --bundles nsis` or `cargo xtask dist --no-sign`.

### Debian Receiver (`.deb`)

Requirements: Debian with WebKitGTK 4.1, Rust `1.100.0`, Node.js 24, and `pnpm`.

```sh
sudo apt install build-essential pkg-config libssl-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev
pnpm install --frozen-lockfile
cargo xtask gen-data
cargo test --locked -p starfolio sharing::
pnpm --filter @starfolio/desktop typecheck
pnpm --filter @starfolio/desktop tauri build --bundles deb
```

### Releases (Maintainers)

- **Updater signing**: Run `pnpm --filter @starfolio/desktop exec tauri signer generate -w ~/.config/starfolio/updater.key`, place the `.pub` string in `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), and store `TAURI_SIGNING_PRIVATE_KEY` & `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` in repository Actions Secrets.
- **Tags**: Push `vX.Y.Z` (`cargo xtask release X.Y.Z`) to publish via `release.yml`, or push `vX.Y.Z-alphaN` / `vX.Y.Z-betaN` to publish pre-releases to `test-latest` via `release-test.yml`.

---

## Acknowledgments, License & Disclaimer

- **Upstream & Ecosystem**: [Moongazer](https://github.com/Capybara-sea/moongazer) (MIT fork base), [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture) (Leyline & capture decoding), [DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData) & [Snap.Metadata](https://github.com/wangdage12/Snap.Metadata) (game data), [Genshin Optimizer](https://github.com/frzyc/genshin-optimizer) (GOOD schema), [Snap Hutao](https://github.com/DGP-Studio/Snap.Hutao) / [Enka.Network](https://enka.network) / [Project Amber](https://gi.yatta.moe) (runtime game icons & import compatibility), [Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic) (SIL OFL 1.1 UI font), [原神游逸旅闻](https://www.bilibili.com/toy/genshin-travelers-tales) by 栖霆杨 (anecdote references, used with permission), [Genshin Impact Wiki](https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki) (recipe sources).
- **License**: Source code is licensed under [MIT](LICENSE). **Starfolio's logo, app icons, and newly designed README artwork are excluded from the MIT License with all rights reserved** (`assets/logo/`, `apps/desktop/src-tauri/icons/`, `assets/screenshots/`, and in-app brand graphics/animations). Third-party notices are detailed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Disclaimer**: Starfolio is an unofficial fan-made tool not affiliated with or endorsed by miHoYo or COGNOSPHERE PTE. LTD. (HoYoverse). Genshin Impact and all game names, data, and runtime icons remain trademarks/copyrights of their respective owners; this repository and its README artwork hold no game art files, fonts, or game data tables.
