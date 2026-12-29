# Changelog

All notable changes to this project will be documented in this file. The
Chinese version is [CHANGELOG.md](CHANGELOG.md).

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.8.10-alpha2] - 2026-12-29

### Fixed

- Fixed the home calendar and task list showing events as live when their announcements were published. For phased events, the calendar now reads the first opening and final end from the schedule table. The Wind's Refrain, the Flower's Name starts on December 31 at 10:00 server time.
- Recognize more date range separators in English and Chinese announcements. Starfolio refreshes notices on the first online launch after updating and skips incomplete schedules to avoid showing an incorrect countdown.

## [0.8.10-alpha1] - 2026-12-28

### Changed

- Weekly boss discounts now appear to the right of Expeditions on the home calendar. An amber check marks two discounts used and a green check marks all three. Hover for the remaining count and time until the weekly reset.
- The permanent Stygian Onslaught summary is gone. Its place shows the Disturbance Outbreak dates and countdown only while the outbreak is active. The full event and its announcement remain on the timeline.
- The calendar hides bundle and Battle Pass announcements while keeping other events and wish banners.

## [0.8.9] - 2026-12-28

### Changed

- Upgrading from 0.8.8 or a 0.8.9 alpha automatically updates the local database and keeps existing records. If you may roll back, go to Settings → Data → Open folder before upgrading, quit Starfolio completely and copy the whole folder. Older versions cannot open the upgraded database. The 0.8.9 betas already use the new format.
- If you used Equip in game in 0.8.9 beta1 or beta2, check that your weapons are still locked. If you equipped, located, locked or unlocked artifacts through those builds, also check their locks and stars. This update cannot reverse changes already made.
- Windows stores wish links per account in Credential Manager. Links remain usable across restarts for up to 24 hours. Starfolio clears invalid links and removes saved links when you disable wish reading or delete the account. Device Link shares only official wish records. Links, temporary records and Radiance marks stay local.
- Stygian Onslaught shows downtime and the current and next enemy lineups. A full clear takes precedence over difficulty when ranking results.
- Updated the capture component to 1.18.13 and filled gaps in 7.3 weekly boss materials, enemy drops, the Imaginarium Theater schedule, Varka's anecdotes and the Lucky Latte recipe source. Lunar Arcana exchange now uses lunar.bettergi.com. Builds use a new Snap.Metadata mirror.

### Added

- In Collection → Quests, search character-specific quests by name and see which require a missing character, higher levels or friendship, or earlier quests. Expand a quest to check its steps, related achievements, prerequisites and weekly unlocks.
- Filter achievements by version and select multiple values in collection column filters. Furnishings combines sets and individual pieces with prices, recipes and blueprints. Fishing Exchange lists rewards and the fish still needed at each association.
- Add, reorder, disable and delete multiple planner goals, or import and export them as JSON. The planner now offers a compact view and lists completed goals separately.
- Character details show wish records, friendship progress, estimated days to maximum friendship and a planner shortcut. Stat bonuses lists artifact main stats, substats and totals, keeping flat and percentage values separate and excluding set bonuses and inactive substats.
- Sort characters by artifact score using miao-plugin weights or filter them by set. Weapons and artifacts have equipment filters and more sorting options.
- The experimental Optimizer assigns artifacts in priority order, assesses which pieces are worth levelling and compares damage, healing or shield strength for custom sets and stat ranges. Results are estimates. Deleting a build or restoring defaults requires confirmation after a three-second countdown.
- On Windows, Starfolio can simulate clicks and keystrokes after confirmation to locate artifacts, lock or unlock them in bulk or equip several characters. Run Starfolio as administrator manually, enable auto sync, use a 16:9 game window and turn off HDR. Press Esc or right-click to stop. Simulated input can put your game account at risk. Use it at your discretion.
- Wishes made during Windows auto sync appear immediately as temporary records. Official records replace them once read, with a reminder after seven days if still pending. You can correct Capturing Radiance marks unless the game confirmed them. UIGF exports include official records only.
- Wish reads show slow responses and retry countdowns and can be cancelled. Choose banners, layout and whether to include your nickname and UID, then copy the image or save a PNG.

### Fixed

- Reopening the game, switching accounts or stopping sync no longer adds offline time to play time. Overlapping sessions count once. Starfolio corrects identifiable late saves across daily resets and keeps original snapshots and change records. Days start at 04:00 UTC+8 and time spent idle in the game counts.
- Distinguished the introductions to An Unwavering Culinary Dream and Woodland Encounter. Variations on Belyi and Chernyi follows the main theater quest. Chance Commission and Research Spillover count once. Corrected missed quest detection for The Empty Courtyard and event progress for Reunite, My Shroom Buddies!
- Quest totals exclude repeat schedules, repeat tea invitations, weekly Selenic Chronicles quests and special guides. The notes filter still shows existing notes.
- Corrected remaining weekly boss discounts, early version previews and overlapping calendar labels. Talent goals for level 95 and 100 characters are preserved. Newly obtained weapons match existing planner goals.
- Character stats use artifact upgrade rolls and include applicable permanent and Traveler quest bonuses. Fixed damage calculations for enemies with at least 75% resistance.
- Batch equipping protects characters who need a decision, have no matching build or are outside the batch. In-game actions account for star sorting, artifacts crafted with Sanctifying Elixir and hint dialogs. Starfolio warns when it cannot verify that a lock or star was restored and lists artifacts that will lose stars before unlocking.
- When the default Windows capture method fails to start and its fallback receives almost no game data, Starfolio suggests Npcap instead of repeatedly asking you to log in.
- Hover over truncated names to see them in full. Improved the Cryo icon, dropdown scrollbars, list transitions, hover performance and keyboard focus on filter buttons.

## [0.8.9-beta3] - 2026-12-27

### Fixed

- **If you used Equip in game, check that your weapons are still locked.** If you equipped, located, locked or unlocked artifacts in the game through Starfolio, also check their locks and stars. This update cannot undo changes made by earlier versions.
- On Windows, Starfolio checks that locks and stars were restored after identifying characters and equipment. If a late response or interruption leaves the result uncertain, it asks you to check. Before unlocking artifacts, it lists those that will lose their stars.
- Equipping accounts for starred pieces within a level and set. Locating and locking recognize artifacts crafted with Sanctifying Elixir. Starfolio closes lock and star hints without changing your reminder preference.
- Batch equipping protects characters whose builds involve a trade-off or have no match. With the improvement filter on, Starfolio skips changes that would take pieces from characters outside the batch and shows how many it skipped.
- When the default auto sync method fails to start and its fallback receives almost no game data, Starfolio suggests switching to Npcap instead of repeatedly asking you to log in again.
- Corrected the damage calculation for enemies with 75% or higher resistance and improved keyboard focus visibility on filter buttons.

### Added

- Copy a wish history image to the clipboard with the banners, style, nickname and UID settings in the preview. You can still save the PNG afterwards.
- Deleting a build or restoring defaults requires confirmation after a three-second countdown. The confirmation applies only to the original account and character.

### Changed

- Builds now use a working Snap.Metadata mirror with the same game data.

## [0.8.9-beta2] - 2026-12-23

### Added

- The new Stat bonuses tab in character details shows each stat's total from equipped artifacts, split into main stats and substats. Flat and percentage HP, ATK and DEF appear on separate rows. Totals exclude set bonuses and inactive substats.

## [0.8.9-beta1] - 2026-12-21

### Added

- Add, reorder, disable or delete multiple goals and import or export plans as JSON. The planner offers a compact view and lists completed goals separately.
- Expand quests to check missing steps, related achievements, prerequisites, required characters, levels, friendship and weekly unlocks. Filter achievements by version and select multiple values in collection column filters.
- Furnishings brings sets and individual pieces together with prices, materials and blueprints. Fishing shows rewards and the fish still needed at each Fishing Association.
- Character details now show wish history, a planner shortcut, friendship progress and estimated days to max friendship. Sort characters by artifact score using miao-plugin weights or filter by set. Weapons and artifacts have equipment filters and more sort options.
- The experimental Optimizer assigns artifacts in character priority order, evaluates pieces worth levelling, and compares damage, healing or shield strength with custom sets and stat ranges. Scores and suggestions are estimates.
- On Windows, after confirmation, Starfolio can simulate clicks and keystrokes to recognize the inventory, lock or unlock artifacts in bulk, locate promising pieces and equip multiple characters. Run Starfolio as administrator manually, enable auto sync and use a 16:9 game window with HDR off. Press Esc or right-click to stop. Simulated input can put your game account at risk. Use this feature at your discretion.
- Wish reads show slow responses and retry countdowns and can be cancelled. Export a PNG with selected banners, a choice of styles and optional nickname and UID.
- On Windows, wishes made during auto sync appear as temporary records until official history replaces them. A reminder appears after seven days. You can correct Capturing Radiance marks unless the game confirmed them. UIGF exports include official records only.

### Changed

- The first launch upgrades the database. If you may need to roll back, close Starfolio and back up the data directory before upgrading. Older versions cannot open the upgraded database.
- Wish links are stored per account in Windows Credential Manager on this PC and work across restarts for up to 24 hours. Invalid links are cleared, as are saved links when you turn off wish reading or delete the account. Device Link shares official wish records only. Links, temporary records and Radiance marks stay local.
- Stygian Onslaught shows downtime and the current and next enemy lineups. A full clear takes precedence, followed by difficulty.
- Updated the Lunar Arcana exchange to lunar.bettergi.com. Completed the 7.3 data for two weekly boss materials, enemy drops, the Imaginarium Theater schedule, Varka's anecdotes and the Lucky Latte recipe source.
- Hover over a truncated name to see it in full. Improved the Cryo icon, dropdown scrollbars, list transitions and hover performance.

### Fixed

- Fixed remaining weekly boss discounts after four or more runs, next-version previews starting early and overlapping text on the calendar timeline.
- Talent goals for level 95 and 100 characters are kept, and newly obtained weapons match their planned goals.
- Character stats use artifact upgrade rolls and include applicable permanent bonuses and Traveler quest bonuses.
- Quest totals exclude repeat schedules, repeat tea invitations, weekly Selenic Chronicles quests and special guides. Corrected the status of some unavailable quests. Old notes remain accessible through the notes filter.

## [0.8.9-alpha3] - 2026-12-17

### Fixed

- Fixed offline time being added to Today and Total on the home page when reopening the game. Previous logins stop counting when auto sync stops or you switch accounts. Overlapping intervals count only once.
- Starfolio now corrects identifiable cases where an old login was saved after the next daily reset. Play time and recent login ranges reflect the correction. Original snapshots and change records stay intact.
- The Play time tooltip now explains that the day starts at 04:00 (UTC+8) and that time spent idle in the game counts.

## [0.8.9-alpha2] - 2026-12-17

### Added

- Collection → Quests now has a Character-specific filter. Search by character name across 82 quests, including the witches' quests, Linnea's field trips, Sandrone's tea parties and intelligence commissions.
- Pending quests are grouped by whether the character requirements are met, a character is missing, or an owned character needs more levels or friendship. Each row shows the required characters and stat targets. Expand Prerequisites to check quest progress separately.
- The filter distinguishes quests that accept either character from those that require both. Missing snapshot data is flagged separately. Completed, in-progress and unavailable branches keep their existing status.

## [0.8.9-alpha1] - 2026-12-17

### Fixed

- Collection → Quests now labels the introductions to An Unwavering Culinary Dream and Woodland Encounter. Completing A Delicacy for Nara or The Children of Vimara Village also completes the corresponding introduction if its record is missing. Notes and active quest records are preserved.
- Variations on Belyi and Chernyi now follows the theater quest's completion record. After reaching one ending and finishing the quest, you no longer need to complete all 16 schedule activities.
- Chance Commission and Research Spillover now count as one choice. Finishing Descending Moon marks The Empty Courtyard as missed if you never accepted it.
- Later Sightseeing With Friends quests now confirm completion of Reunite, My Shroom Buddies! After the event ends, snapshots with no related progress show the event route as Unavailable, with a hint about the separate encounter in Bayda Harbor.

## [0.8.8] - 2026-12-17

### Added

- Track Archon, Story and World Quests and Hangout Events in Collection → Quests. Filter by type, region or progress, expand Prerequisites to check each requirement, or search for guides by quest title on Windows.
- Filter quests by Not open yet, Missed or Unavailable. Hover for the reason or local opening time. “The Wind’s Refrain, the Flower’s Name: Echoes” updates when the event opens on your server, preserving progress on accepted and completed quests.
- Write a multiline note for each quest, Hangout Event or achievement tier. Press Ctrl + Enter to save, preview notes in the list, search their text or select With notes. Notes stay on this device across snapshots of the same account. Deleting a snapshot keeps your notes. Deleting the account removes them.
- View stats and upgrade materials for Anastasya, Danica, Silverdawn, Torrents of Spring and Blazing Lionfang in Genshin Impact 7.3. Wish history recognizes both character banners and the weapon banner from Phase 1. The Serenitea Pot collection adds nine Snezhnaya gift sets and their companion rewards.
- The planner shows base talent levels for owned characters. It calculates how far your materials can take you through levels and ascensions, then shows which talents you can upgrade with the remaining materials. Hover over a material to see which enemies drop it and which goals need it.
- Expand a character or weapon in the wish summary to see copies, pull times and pity. Past banners list four-star drops and whether they were featured. Multi-target forecasts support custom weapons and use a community estimate for Capturing Radiance.
- Lunar Arcana lists held, missing and tradable cards. Copy an exchange code or open the BetterGI exchange site after checking whether the link includes your UID and card counts.
- Furnishing sets show the Realm Currency needed for missing blueprints and furnishings, your balance and items to obtain elsewhere. Completed achievements show counts where the game provides them.
- Launch the Chinese or global client from the Windows sidebar and see the current session time. Manage paths in Settings. Starward tracks games launched from Starfolio by default when detected, with an option to turn it off. Starting Starfolio at sign-in is off by default. Enable it during setup or in Settings and choose whether to start in the tray.
- On Windows, enable Save full packet captures in Settings → Auto sync before login and open the capture folder from there. Recording is off by default and remembers your choice. It stops at 2 GiB without overwriting earlier files. Captures can contain account and network details. Keep them private.

### Changed

- Removed the To-do card from Home. The calendar keeps daily tasks, event progress and manual checks. Daily Commissions and Expeditions now sit side by side. Hover over events with announcements for dates, Adventure Rank requirements and a link to the notice.
- Wish records stack by banner. Drag, use the arrow keys or select a banner to switch cards. Each card offers sequence, grid and bar views.
- Cooking pairs special dishes with their base dishes, hides unlearned recipes exclusive to other servers by default and lets you hide expired recipes. Cooking, furnishing sets and Radiant Spincrystals share the same sorting and filtering controls.
- Updated the capture component to 1.18.10. Learning recipes, gaining cooking proficiency and adding Radiant Spincrystals update the collection during play. Missing Stygian Onslaught records now prompt you to open Battle Records Review in the game.
- The planner groups custom materials by region and Dream Solvent with the new weekly boss drops. Artifact slot and weapon filters use in-game icons. Two 7.3 recipes have updated source notes. The latte recipe’s availability remains unconfirmed.

### Fixed

- Fixed stale Daily Commission counts and missing credit for Katheryne’s 20 Primogems in 7.3. Starfolio verifies progress and the final claim separately. At 4/4 with no claim information, Home shows “Claim status unknown”.
- On Windows, guide shortcuts intercept keys only while Genshin Impact has focus. Arrow keys and custom bindings work in other windows and the guide search field, even if you hold a key while switching windows.
- Corrected mutually exclusive routes, event follow-ups, multi-day chains and reputation quests. Removed circular prerequisites in Natlan. “Next Time, On King of Invokations...” now requires the Sumeru daily commission “King of Invokations”. “Equivalent Exchange” and “The Narukami Trail” show commission requirements and mark incomplete history as Unconfirmed.
- The Chasm Delvers counts either introduction once and recognizes going straight to Muning. The event and permanent versions of the Fungi reunion quest share progress. “Palace Maid’s Discipline” shows all six chapters separately.
- Imported wishes now match game records one at a time by banner, item and time to reduce duplicates. Connected viewers receive corrected record IDs even when the count stays the same.
- Starfolio retries other icon sources when one returns a web page. The Debian receiver uses bundled data when an older data pack lacks quest tables. Fixed a Debian build error in the wish import and export dialogs.
- Fixed a missing What’s New dialog when upgrading from an alpha or beta to the corresponding stable release.

## [0.8.8-beta6] - 2026-12-17

### Fixed

- Fixed stale Daily Commission counts and missing claim status after collecting Katheryne’s 20 Primogems in Genshin Impact 7.3. Starfolio checks the commission count and final reward separately and keeps the existing checks against false claims.
- On Windows, guide video shortcuts now intercept keys only while Genshin Impact has focus. Arrow keys and custom bindings work normally in other windows and in the guide search box, even when you hold a key while switching windows.

## [0.8.8-beta5] - 2026-12-16

### Added

- Write a progress note for each quest or achievement tier in Collection. Click the notebook beside a title to record steps, counts or plans. Notes support multiple lines and Ctrl + Enter to save.
- Click a note preview to edit or delete it. Search note text in either list or select “With notes” to find your entries.
- Notes stay on this device and are shared across snapshots of the same account. Deleting one snapshot keeps the notes. Deleting an account removes its local notes.

### Fixed

- Fixed a Debian receiver build error in the wish history import and export dialogs.

## [0.8.8-beta4] - 2026-12-16

### Added

- Collection → Quests now has a “Not open yet” tag and filter. Hover to see the local start time. “The Wind’s Refrain, the Flower’s Name: Echoes” switches to “Not completed” when the event opens on your server. You can still check the story prerequisite. Accepted and completed quests keep their progress.

### Fixed

- “Next Time, On King of Invokations...” now lists the Sumeru daily commission “King of Invokations” as its prerequisite. Quests such as “Equivalent Exchange” and “The Narukami Trail” show the commission region and any repeat or branch requirements. Incomplete commission history is marked “Unconfirmed”.
- Corrected prerequisites and missed quest detection for mutually exclusive routes, event follow-ups, daily quest chains and weekly reputation quests. Removed circular dependencies in several Natlan quests.
- The Chasm Delvers counts either introduction once and recognizes going straight to Muning. The event and permanent versions of the reunion with the Fungi at Port Bayda share progress.
- Updated the Version 7.3 quest data. “Palace Maid’s Discipline” now shows all six chapters and their progress.

## [0.8.8-beta3] - 2026-12-16

### Added

- On Windows, turn on Save full packet captures in Settings → Auto sync before login to troubleshoot login or reward issues. Open capture folder takes you to the local .pcapng files. Recording is off by default and remembers your choice after restart. It stops at 2 GiB total without overwriting older files. Captures may contain account and network details. Keep them private.

### Fixed

- When Daily Commissions reach 4/4 without a reward status, Home now shows “Claim status unknown” instead of “Reward claimable”. Confirmed claims still show a check mark.

## [0.8.8-beta2] - 2026-12-16

### Added

- Each quest in Collection → Quests now has a search button. On Windows, it opens the built-in browser and searches for guides using the quest title.
- Expand Prerequisites to check progress on known quest requirements. Filter by Missed or Unavailable and hover over a status to see why.

### Changed

- The home calendar now shows Expeditions next to Daily Commissions so you can see commission progress and expedition timers together.

### Fixed

- The planner groups Dream Solvent with the new weekly boss drops. Two 7.3 recipes now have source notes. The latte recipe's availability is still unconfirmed.

## [0.8.8-beta1] - 2026-12-16

### Added

- View stats, talents and constellations for Anastasya and Danica from Genshin Impact 7.3 and plan their ascensions and talent upgrades.
- View stats, refinement effects and upgrade materials for the five-star bow Silverdawn, the five-star claymore Torrents of Spring and the four-star claymore Blazing Lionfang.
- Wish history recognizes both character events and the weapon event for the first phase of 7.3. The Serenitea Pot collection includes nine new Snezhnaya gift sets and their companion rewards.

## [0.8.8-alpha2] - 2026-12-15

### Added

- Wish records now stack by banner. Switch cards by dragging, using the arrow keys or selecting a banner. Each card offers sequence, grid and bar views.
- The collection now shows held, missing and spare Lunar Arcana. Copy a Box code or confirm before opening the BetterGI exchange site. The prompt explains whether the link includes card counts and the account UID.
- Planner material tips show the monsters that drop the item and the goals that need it. Custom materials are grouped by region.
- Windows can start Starfolio at sign-in, either in the tray or with the main window open. This option is off by default.
- Launch the Chinese or global Genshin Impact client from the Windows sidebar and see the current session time. Manage game paths in Settings. When detected, Starward tracks games launched from Starfolio by default. You can turn this off in Settings.

### Changed

- Cooking hides unlearned recipes exclusive to other servers by default and can hide expired recipes. Special dishes appear next to their base dishes. Cooking, furnishing sets and Radiant Spincrystals share table styles, column sorting and filters.
- Artifact slots and weapon types use in-game icons in filters.
- Removed the overview To-do card. The calendar keeps daily tasks, event progress and manual checks. Events with announcements show dates, any Adventure Rank requirement and a prompt to open the notice on hover. Other events keep the group description. Calendar filters are unchanged.

## [0.8.8-alpha1] - 2026-12-15

### Added

- The planner shows base talent levels for owned characters. Upgrade suggestions cover consecutive levels and ascensions, then talents affordable with the remaining materials.
- The wish summary lists characters and weapons with their pull counts, times and pity. Past banners show four-star drops and whether they were featured.
- Multi-target forecasts support custom weapons and use a community estimate for the Capturing Radiance counter.
- The collection now tracks Archon, Story and World Quests and Hangout Events, with filters for region and progress. Completed achievements show counts where the game provides them.
- Furnishing sets show the Realm Currency needed for missing blueprints and purchases, the amount in the bag and items to obtain elsewhere.

### Changed

- Updated the capture component to 1.18.10. Learning a recipe, gaining cooking proficiency or adding a Radiant Spincrystal updates the collection during play.
- Missing Stygian Onslaught records now point to Battle Records Review in the game.

### Fixed

- Reconcile imported wishes with game records one at a time by banner, item and time. Linked viewers receive corrected record IDs even when the count stays the same.
- Try another icon source when the first returns an HTML page. The Debian viewer falls back to its bundled collection for older data packs without quests.

## [0.8.7] - 2026-12-15

### Changed

- Daily Commissions and Expeditions stay at the top of the calendar. Commission progress and reward status appear above Expeditions, separate from the wish and event timeline.
- Removed the setting to mark commissions complete at 4/4. The calendar shows “Reward claimable” until Katheryne’s final reward is collected.
- Expeditions show character portraits and a countdown, then prompt you to collect rewards when all dispatches finish.
- Monthly analysis lets you choose a month and counts Primogem and Mora gains from 04:00 on the first day of the month without deducting spending.

### Fixed

- Collecting all 60 Primogems from Katheryne or taking 40 from the handbook and then 20 from Katheryne now updates the reward status without another login.
- Unrelated messages no longer reduce commission progress or clear the claimed status.

## [0.8.7-beta5] - 2026-12-13

### Fixed

- Windows capture now records Katheryne’s final commission reward immediately, whether collected directly or after the handbook rewards. The optional 4/4 completion setting is unchanged.
- Unrelated messages no longer lower daily commission progress or clear the claimed status.

## [0.8.7-beta4] - 2026-12-10

### Added

- Added a Calendar setting to mark Daily Commissions complete at 4/4. It defaults to off, so the calendar waits for reward collection unless enabled.

## [0.8.7-beta3] - 2026-12-10

### Fixed

- Moved expeditions back to the top of the home event calendar, keeping character portraits, the collection badge and the countdown.

## [0.8.7-beta2] - 2026-12-10

### Changed

- The home Expeditions row shows an empty circle beside its label and "To collect" after the avatars once every dispatch is done; while running it shows a green check and the time left, without the old "all done" count.

## [0.8.7-alpha1] - 2026-12-10

### Changed

- The home "Monthly summary" now totals the Primogems and Mora gained in the chosen month since 04:00 on its 1st, counting only increases.
- A month picker in the card's top right opens earlier months.

## [0.8.6] - 2026-12-09

### Added

- The home calendar now reads the in-game notices, showing current wishes and events with details, images, rate-up characters and weapons, and links to the to-do list.
- The calendar includes the Spiral Abyss, Imaginarium Theater, Paimon's Bargains, daily commissions, weekly boss discounts and the in-game notice's Stygian Onslaught, each with its completion.
- The character page adds a 5★ / 4★ rarity filter that combines with the element filter and search; the detail page's previous and next follow it too.
- Adding a plan goal supports "max level only" and "equipped only"; adding a character can add its equipped weapon at the same time.
- The weapon page adds a "Show refinable (4★ and above)" filter: two or more copies of the same 4★ or 5★ weapon below refinement 5; the button matches "Unequipped only".
- A "Reset" button in the calendar's header returns the timeline to its default position.

### Changed

- The side bar is a flat list without the "Account data" and "Development" group titles; the notification bells and reminder settings left on the home daily, current challenges and to-do cards are removed.
- The home totals drop their comparison with the previous snapshot and are shorter; Realm Currency is a sixth tile showing the amount over its cap between Primogems and Characters; the mini window fits all six on one row with less padding.
- Welkin days left, and the Original Resin count and refill time, move to the header left of the daily reset.
- Paimon's Bargains moves from the to-do card to the calendar, on the monthly reset at 04:00 on the 1st; it is done once every limited Fate is bought.
- Daily commissions and weekly boss discounts move to the calendar; the commissions label sits left of its bar and it leads the done periods; the boss discounts reset on Monday at 04:00, show a green check at three uses and a brown half check at two, between unfinished and done.
- The calendar keeps wishes at the top and puts unfinished before done; countdowns over 24 hours show whole days; it opens with the current time a quarter into the visible width, and returns there when the home page is shown again or Reset is pressed.
- The calendar no longer shows Adventure Rank tags or Genius Invokation TCG events; the Stygian Onslaught keeps the in-game notice instead of a period of its own, and counts as done at difficulty 3 or higher; "Event calendar" is renamed "Calendar".
- Removed the home page's "Current Challenges" card; challenge history can still be opened from the home page; the calendar moves above the daily card.
- The "add the equipped weapon too" option moves to the top right of the character editor; checked by default, it adds on Done, and cancelling only undoes the character.

### Fixed

- Sync authorisation no longer locks the app's own directory under `Program Files\Starfolio` as read-only; an unwritable portable data directory is explained at startup.
- The new plan goal editor can be cancelled; clicking the backdrop no longer confirms it.
- On first launch, the calendar's now line no longer starts to the right of the visible area; it starts a quarter in from the left.

### Security

- `serde_json` updated to 1.0.157, fixing RUSTSEC-2026-0649 and RUSTSEC-2026-0650.

## [0.8.6-beta6] - 2026-12-09

### Fixed

- On first launch, the calendar's now line is no longer to the right of the visible area; it starts a quarter in from the left.
- A reset button in the calendar's header returns the timeline to its default position.

## [0.8.6-beta5] - 2026-12-09

### Changed

- The Realm Currency tile shows the amount over its cap, while its label stays "Realm Currency".
- The daily commissions label sits to the left of its day-wide bar in the calendar, and it stays at the top of the done periods once completed.
- "Event calendar" is renamed "Calendar".

## [0.8.6-beta4] - 2026-12-09

### Changed

- The home totals drop their comparison with the previous snapshot and are shorter; Realm Currency is a sixth tile between Primogems and Characters.
- The mini window fits all totals on one row, with less padding.
- Welkin days left, and the Original Resin count and refill time, move to the header left of the daily reset.
- Daily commissions and weekly boss discounts move to the event calendar; two of three boss uses show a brown half-done check between unfinished and done.
- The event calendar moves above the daily card.

## [0.8.6-beta3] - 2026-12-09

### Changed

- Paimon's Bargains moved from the to-do card to the event calendar, on the monthly reset at 04:00 on the 1st; it is done once every limited Fate is bought.
- The event calendar keeps wishes at the top, with unfinished activities above done ones.
- Countdowns over 24 hours show whole days in the event calendar and the to-do card.
- The event calendar opens with the current time a quarter into the visible width, and returns there when the home page is shown again.
- Removed the home page's "Current Challenges" card; challenge history can still be opened from the home page.

## [0.8.6-beta2] - 2026-12-09

### Changed

- The event calendar no longer shows Adventure Rank tags.
- The event calendar no longer adds its own Stygian Onslaught period; the game notice's remains, and it counts as done when every fight is won at difficulty 3 or harder.
- The event calendar no longer shows Genius Invokation TCG events.
- The Spiral Abyss and Imaginarium Theater show their completion on the event calendar.

## [0.8.6-beta1] - 2026-12-09

### Added

- The home event calendar now reads the in-game notices, showing current wishes and events with details, images, Adventure Rank requirements, rate-up characters and weapons, and links to the to-do list.
- The calendar also includes the Spiral Abyss, Imaginarium Theater and Stygian Onslaught periods, with the Stygian Onslaught's Disturbance Outbreak.

## [0.8.6-alpha2] - 2026-12-09

### Changed

- When adding a character, "Add the equipped weapon too" now sits at the top right of the character editor: checked by default, applied on Done, and left out when cancelled.

## [0.8.6-alpha1] - 2026-12-09

### Added

- The Characters page has 5★ / 4★ rarity filters that combine with element and search filters; the detail page's previous and next buttons follow the same order.
- The planner's Add Goal dialog can show only targets below max level or only equipped weapons; adding a character can also add the weapon it has equipped, with a checkbox to turn that off.

### Fixed

- Authorizing the sync helper no longer makes Starfolio's own `Program Files\Starfolio` folder read-only; a portable build whose data folder cannot be written now explains the problem at startup.
- A newly added planner goal's editor can now be cancelled, and clicking the backdrop no longer counts as Done.

### Security

- Updated `serde_json` to 1.0.157 for RUSTSEC-2026-0649 and RUSTSEC-2026-0650.

## [0.8.5-beta2] - 2026-12-09

### Changed

- The Weapons page's refinable filter now uses the same checkbox style as "Unequipped only".

## [0.8.5-beta1] - 2026-12-09

### Added

- The Weapons page has a "Show refinable (4★ and above)" filter. It lists 4★ and 5★ weapons with at least two copies below refinement 5, hiding copies that are already at refinement 5.

## [0.8.5-alpha1] - 2026-12-09

### Changed

- The side menu is now a flat list without the "Account" and "Progression" group labels.
- Removed the leftover reminder bells and reminder settings from the Daily, Current Challenges and To-do cards.

## [0.8.4] - 2026-12-09

### Added

- Global shortcuts for guide videos, active only while the game connection is green and the guide page is in front: Caps Lock pauses or resumes, ← rewinds 5 seconds, → forwards 15 seconds and ↓ goes to the next episode by default. They can be rebound in Settings. The elevated sync helper captures them, so they also work when the game runs as administrator.

### Changed

- Mini mode's drag and restore buttons now share one translucent pair at the bottom right, the same across the guide home, search, watch and other tabs.
- The Test update channel now also checks the newest stable release, so test builds upgrade when stable is newer than the last test build.
- Test builds use `-alphaN` and `-betaN` suffixes; stable releases only increment the patch number.

## [0.8.4-beta1] - 2026-12-09

### Added

- Global shortcuts for guide videos, active only while the game connection is green and the guide page is in front: Caps Lock pauses or resumes, ← rewinds 5 seconds, → forwards 15 seconds and ↓ goes to the next episode by default. They can be rebound in Settings. The elevated sync helper captures them, so they also work when the game runs as administrator.

## [0.8.4-alpha1] - 2026-12-08

### Changed

- Mini mode's drag and restore buttons now share one translucent pair at the bottom right, the same across the guide home, search, watch and other tabs.
- The Test update channel now also checks the newest stable release, so test builds upgrade when stable is newer than the last test build.
- Test builds use `-alphaN` and `-betaN` suffixes; stable releases only increment the patch number.

## [0.8.3] - 2026-12-08

### Changed

- Windows Guides keeps the current page when switching sections. Playing videos pause while away and resume on return. Paused videos stay paused.
- Mini mode always starts with the episode list closed and preserves the normal window's preference.
- Includes both previews' Bilibili video search, one checkpoint per video, hidden danmaku input, 5-second rewind, 15-second skip and next episode controls.

## [0.8.2] - 2026-12-08

### Changed

- Guides now open Bilibili video search directly and hide the danmaku input strip in both layouts.
- Keep the last watched part and timestamp per account and video, merging earlier per-part records.
- Skip back 5 seconds, skip forward 15 seconds or jump to the next part.

## [0.8.1] - 2026-12-08

### Changed

- Windows preview of the rebuilt guide viewer with native search cards, episode selection and local history. Sign-in and playback use Bilibili pages, with video-only web search as a fallback.
- Keeps the existing Stable and Test update channels. Please test sign-in, resume and the mini window.

## [0.8.0] - 2026-12-08

### Added

- A Windows-only built-in Bilibili guide player: search and watch Bilibili videos in the main window, with official QR/password sign-in, part resume, the mini layout, fullscreen and local viewing history.
- The About page's update card now has a Stable / Test channel: Stable uses normal releases; Test checks the `test-latest` pre-release channel for early acceptance.

### Changed

- Stable version tags now publish the release directly; test builds use GitHub pre-releases and a separate test update channel, so the two do not overwrite each other.

## [0.7.4] - 2026-12-08

### Changed

- The mini planner's material cells are closer together, fitting five materials per row.
- The mini planner hides its subtitle (snapshot time, goal count and account note).

## [0.7.3] - 2026-12-08

### Changed

- The mini planner title is 12 pt, subtitles and goal-card titles 10 pt, and target values 12 pt;
  talent/level labels, card footers and material text are unchanged.
- Character, material and wielder pictures in the mini planner are two thirds their previous size.
- The mini planner hides the Settings, Add character and Add weapon buttons at the top right.

## [0.7.2] - 2026-12-08

### Changed

- The mini planner hides the left summary column; one goal fills the row, two or more use two
  columns, an odd last card stays half width, and type is close to the normal window size.

## [0.7.1] - 2026-12-08

### Fixed

- The transparent drag strip at the top of the mini window covered the Home icon and made it
  unclickable.

### Changed

- The mini window is now 690×400: a 50 px icon rail plus a 640×400 page scaled from the
  1280×800 layout.
- The mini rail no longer needs a scrollbar; icon sizes are unchanged.

## [0.7.0] - 2026-12-08

### Added

- Windows mini window: 529×300, always on top over a borderless game; the rail shows icons
  only, the account shows only its avatar, sync state is a colored dot, and the current page is
  scaled from the full layout.

## [0.6.3] - 2026-12-08

### Changed

- Time played now shows today and all time only.
- Home's Mora tile always shows three significant digits.
- The Parametric Transformer was removed from Daily.
- Home's count tiles replace the artifact counts with Intertwined / Acquaint Fate.
- Current challenges hide the Abyss blessing and the Theater's elements, guests and openers.

## [0.6.2] - 2026-12-07

### Changed

- The old Overview is now Home: reset countdowns, time played and the event calendar have a new
  layout; snapshot selection, Collection and the Mora/Primogem charts were removed.
- Leyline file import moved to Settings.
- The message center, reminders and system notifications were removed; only the restart prompt
  after an update download remains.

## [0.6.1] - 2026-12-07

### Added

- Windows and Debian device link: sync one account's snapshots, wishes, planner and tasks over
  an encrypted LAN connection; Debian can view the data offline.
- Auto sync's refresh interval can be 1, 5 or 15 seconds, 15 by default; history still batches
  every 15 seconds.
- Windows sends its game data pack to Debian; new characters and materials only need a Windows
  update and a Debian restart.
- Windows auto update is back: installs and portable builds check GitHub Releases for signed
  updates.

### Fixed

- Planner: with Mora short, goals further down count what can be combined too; the Mora
  combining costs is counted in the Mora still needed.
- Planner: EXP books now sit in the Ascension row, and Mora is split between the Ascension and
  Talents rows by what it is spent on.
- Fixed a Windows device-link handshake that could close before the peer's reply arrived.

## [0.6.0] - 2026-12-07

### Added

- Weapons, cooking, spincrystals and banner history can now be searched.

### Changed

- A more consistent look and smoother motion across the app.
- Unfinished hidden achievements are hidden by default; tick "Hidden achievements" to show them.
- Challenge history follows the current account; accounts only imported from Snap Hutao, with no snapshot, no longer show past seasons.
- Some cooking type and furnishing set names were adjusted.
- WebView2 113 or later is now required; older versions get an update prompt at startup.
- The To-do card's "Shown tasks" popover now has a title and a short explanation.

### Fixed

- The installer no longer asks for a language.
- The notice for a failed update download is now red.

## [0.5.7] - 2026-12-05

### Changed

- Game icons now come first from Snap Hutao's icon host, quicker from mainland China; the ones it lacks still come from Enka.Network and Project Amber.

### Fixed

- Banner history counts the Chronicled Wish's five-stars in "Since" and the counts.
- Old wishes another tool filled in at one made-up time no longer mark limited five-stars as lost 50/50s.
- With auto sync on, the Artifacts page no longer jumps back to page 1, and Inventory and Achievements no longer cut back to the first 60.
- Achievements: the counts on the state filters follow the search and "Exclude hidden" too, as the list does.
- Travelers' Tales: an empty list with an area or character picked now says "No matching anecdotes", not "All completed".
- Searching the full wish records and the wish prediction targets ignores letter case.

## [0.5.6] - 2026-12-03

### Changed

- Wish records: before any records are there, the page also offers Update records.

## [0.5.5] - 2026-12-03

### Added

- Wish records: the menu of "Update records" can update all records to fill in gaps, read with a
  wish history link from another tool, or copy the link for other tools.

### Changed

- The wish history is no longer read by itself: open it in the game once, then click Update records
  on Moongazer's wishes page; click it again any time later in the same login (within 24 hours).
- With glass on, the shade behind dialogs is lighter, so their glass shows.
- Importing and exporting wish records moved into the wishes page's settings button, and the Wishes
  section of Settings.

### Fixed

- Wish forecast: after the pity was edited by hand, newly read wish records now update it instead
  of the edited values staying.
- With an outdated WebView2 Runtime, the window is no longer blank: the app says so at start and
  can download and install the latest one.

## [0.5.4] - 2026-12-02

### Added

- Travelers' Tales: a "How it works" note on how anecdotes refresh and how many Stamps there
  are.
- Overview to-do: hovering a task's name says what it is (such as Paimon's Bargains).

### Changed

- The wishes page drops its account picker and follows the account picked at the lower left.
- Wish predictions: Genesis Crystals and the wish refund are counted in with a switch.
- Icon prefetch downloads 8 at a time and no longer slows down while the game runs.
- The planner drops its account picker and follows the account picked at the lower left.
- Wishes: older UIGF files that name items without IDs are also read in Traditional Chinese,
  Japanese and Korean; skipped records now say whether they were other banners or unreadable;
  exports are UIGF v4.2.

### Fixed

- Wishes: a UIGF v4 file without a time zone is read in its server's time zone by UID (it
  was always UTC+8).

## [0.5.3] - 2026-12-02

### Added

- Npcap as a way to read for auto sync. If sync still fails, try switching to Npcap in
  Settings → Auto sync → Reading method.

### Fixed

- Auto sync now links Teyvat.me Capture v1.18.8 (its new chest data is for uploads only;
  Moongazer does not keep it).

## [0.5.2] - 2026-12-02

### Changed

- Furnishing sets: the by-set view filters all sets, sets not obtained, or those with Primogems
  to claim (the default); the first two show every companion, styled as to claim, claimed or not
  owned.
- The overview's current challenge bars now fill as the period goes by, nearly full on its last
  day.

### Fixed

- Wish records: importing a UIGF file no longer does nothing at all on some PCs; Moongazer now
  reads the chosen file itself, and says why and logs it when the file cannot be read.

## [0.5.1] - 2026-12-02

### Fixed

- Auto sync: on some PCs that merge network packets, it no longer stays at "Waiting to enter
  Teyvat" after switching to the compatible way of reading; it switches once more, and entering
  again from the title screen is enough.

## [0.5.0] - 2026-12-02

### Added

- Settings → Data: import wish records, cultivation projects and past Spiral Abyss,
  Imaginarium Theater and Stygian Onslaught records from Snap Hutao, or restore wish records
  from a Hutao Passport (thanks to Masterain98).
- Challenge history on the overview; the wishes and planner pages can switch to accounts that
  only have imported data.

### Changed

- Uses less memory while minimized or in the tray, and keeps only the last 3 pages visited
  open in the background.
- Wish records keep only what UIGF requires; ranks and names are looked up by item id when
  shown.

### Fixed

- Updates: when a newer version comes out after one has been downloaded, restarting installs
  the newest at once, rather than updating twice.

## [0.4.8] - 2026-12-01

### Fixed

- Expeditions: after collecting rewards, or sending characters while others are still out, the
  overview updates at once, without opening the expedition screen again.
- Auto sync: on some networks, it no longer stays at "Waiting to enter Teyvat" after you return
  to the title screen and enter again.
- Wish records: UIGF files from Snap Hutao, whose records give only the item id, now import.
- Achievements: an account that still carries a removed achievement no longer says "1 entry from a
  newer game version".

## [0.4.7] - 2026-12-01

### Changed

- Performance improvements.
- While minimized or in the tray the window is no longer drawn, pages you have left no longer redraw
  as new data comes in, and auto sync takes less of the computer during play.

### Fixed

- Achievements: a hidden achievement that is in the game's data but cannot be got is no longer
  listed, so there are 1,909 in all.
- Auto sync: on some PCs it kept reading the account and never finished; it now changes how it
  reads, and entering the game once more from the title screen, as it asks, finishes the sync.

## [0.4.6] - 2026-11-30

### Added

- A FAQ, opened from the About page or the sync panel, including what to do when auto sync cannot
  read the game with an accelerator on.

### Fixed

- Wish records: when a file from another tool wrote both character event wishes as one, the other
  banner's featured character is no longer tagged Lost, and the guarantees and Radiance count after
  it are right again; importing such a file offers a fix, which moves the wish that gave that
  character back to that banner, in Past banners too.

## [0.4.5] - 2026-11-30

### Added

- Wish records: older UIGF v2 and v3 files can be imported, and records named only in Chinese,
  without item ids, are matched to their characters and weapons.
- Update source: new versions can come from GitHub or the China mirror (CNB). By default both are
  checked at once, one that cannot be reached is passed over, and when both have the new version it
  downloads from the faster one; the About page can test both and show their download speed.

## [0.4.4] - 2026-11-30

### Fixed

- On a PC without Windows' packet monitor (pktmon), auto sync no longer keeps saying it cannot
  read network data; it reads another way instead.

## [0.4.3] - 2026-11-30

### Added

- Furnishing sets: click a furnishing's name to copy it for pasting in the game;
  Furnishings needed also lists the materials for crafting the missing ones, against the
  inventory.
- Reminders: the bell on the overview's daily, current challenges and to-do cards sets, per
  account, when each reminder comes, such as Original Resin reaching an amount, Daily Commissions
  a while before reset or the Spiral Abyss before it ends. They go to the message center, and out
  as Windows notifications while Moongazer runs in the background.

### Changed

- Stygian Onslaught counts as done with every fight won at difficulty 5 or higher (was 6).
- In the first week of each wish phase, the planner and resin plan count every talent and weapon
  Domain as open all day.
- Banner history's table stays fixed in the window and scrolls on its own; drag it with the left
  mouse button to look around.
- The QQ group number on About is now a link; click it to copy the number.

### Fixed

- Past banners: Chronicled Wish cards no longer lay their character and weapon icons outside the
  card.
- Auto sync no longer misses every login when it starts after the game has been running for about
  8 hours or more, such as when Moongazer restarts to update.
- Cards and text no longer shift by a pixel as a page finishes rising in, and the element icon on
  character avatars sits centered.

## [0.4.2] - 2026-11-30

### Added

- Welcome guide: on the first run it walks through the language, auto sync and other common
  settings; it can be opened again from About.
- Turning on auto sync asks for administrator permission only once (and once more after Moongazer
  updates); this can be turned off in Settings.
- Every game icon is downloaded ahead in the background, so pages do not wait for icons to load;
  this can be turned off in Settings.

### Changed

- Dialogs now share the glass look of menus and panels; with Glass effect off in Settings they are
  solid.
- The installer's Chinese pages use Microsoft YaHei UI and show the app's Chinese name.

### Fixed

- Auto sync now links Teyvat.me Capture v1.18.7: after you open the namecard picker in the game,
  the namecards you own are saved too (not shown in the app yet).
- Wishes now know the banners of 7.2 phase II, so wishes on them are no longer all counted as lost
  50/50s. In English, the 6.5 phase II Chronicled Wish is no longer missing, and banner names no
  longer start with "Event Wish" or show one in Chinese.
- Travelers' Tales: without Lauma, the tags and note on "Time to Say Farewell" are no longer faded
  and are easy to read.

## [0.4.1] - 2026-11-29

### Added

- Auto sync now keeps, for 30 days, the game messages that caused each recorded change, to help
  track down problems.
- Collection has a new Cooking page: learned recipes, Proficiency, which special dishes are in the
  Archive, and where to obtain the recipes not learned yet.

### Fixed

- After auto sync reads several other players' profile cards, the overview no longer loses your
  profile picture, name card, birthday and signature.
- When expeditions end, the overview's expeditions no longer drop to one character.

## [0.4.0] - 2026-11-28

### Added

- English interface: switch between Simplified Chinese and English in Settings (the first run
  follows the system language). Game content such as characters, items, achievements and
  anecdotes uses the official English names, and the tray menu and update notes follow too.
- The account list in the side panel can delete an account, with its snapshots, sync
  timelines, wish records, planner and to-do settings; the one auto sync is reading cannot be
  deleted.
- A wishes page: records by banner with pity and past banners, and what your wishes are likely
  to bring. Records import from and export to UIGF v4. Automatic reading, off by default and
  turned on in Settings, reads the game's wish history online when you open it in the game.
- Settings can make closing the window quit Moongazer (by default it still goes to the tray).

### Fixed

- Text in the auto sync panel no longer jumps when the pointer moves over it.
- Auto sync now links Teyvat.me Capture v1.18.5: Bilibili server accounts are expected to be read
  too (not yet tested); the UID comes from the game's login reply first; in another player's
  world, the host's boss data is no longer taken as your own.

## [0.3.5] - 2026-11-26

### Added

- The collection has furnishing sets (the companions' primogems left to claim, and a list of the
  furnishings those sets need with what the bag lacks and how to get it) and spincrystals by
  area. Auto sync now reads the furnishings in the bag.

## [0.3.4] - 2026-11-25

### Added

- Home turns to the game: time to the resets and the next version, the newest snapshot with the
  tasks left, time played as auto sync saw it, and a calendar of the version.
- The overview has a to-do card (battle pass, reputation, shop, Adventure Rank rewards, events and
  custom tasks, ticked by themselves where the snapshot tells) and where to spend resin, a place a
  row in order of priority with what is short there.
- The planner lists up to five goals whose next step has its materials, with what to combine or
  convert first.

### Changed

- Hovering a material in the planner's summary or today list also shows each combining or
  converting step with icons, added up over all goals, and no longer what the bag holds.
- Section titles on the overview sit inside their cards, each card's title on one line at one
  size.
- The achievements page drops the title over the list; in a wide enough window the goals and the
  achievements scroll each on their own.

### Fixed

- Weekly boss discounts in Leyline files from Teyvat.me Capture 1.13.2 and earlier are no longer
  read the wrong way round.
- With auto sync, the list of running events no longer drops to one when a single event moves on
  (spending resin on the weekly training event, trying a trial character).
- Paimon's Bargains carry over from the last time the shop was read, so a new login no longer shows
  them as not read.

## [0.3.3] - 2026-11-24

### Changed

- Hovering a planner material shows what there is for that goal of what it needs, then each
  combining or converting step with icons and what is still needed after them.
- The planner's summary keeps what converting makes up, and what it costs, when showing only what
  is short; weekly boss materials come before world boss ones.

### Fixed

- The planner's note on the event that opens every domain uses the event's name in the Chinese
  client.

## [0.3.2] - 2026-11-23

### Added

- The achievements page can sort by finish time, the latest first.
- Auto sync notes which twin the Traveler is, and the pages show the Traveler with that portrait.

### Changed

- The daily card estimates when Realm Currency will be full from the Adeptal Energy, and counts it
  up over time.
- The planner's material cells say what is short, or once there is enough, what is needed, in grey,
  and fade.
- Right-clicking in the app no longer opens the browser's menu, except in text fields.
- The UI font is now Sarasa Gothic, with Segoe UI for digits; semibold titles and names no longer
  show as bold.
- Status colors are one set across the app: green for done and gains, amber for warnings, red for
  errors, shortages and losses. Errors and shortages read better in the dark theme, green and amber
  text in the light theme.

## [0.3.1] - 2026-11-23

### Added

- After auto sync is first started by hand, Moongazer asks whether to start it with the app.
- About can show the changelog, and the first start after an update shows what changed.
- The planner can count on converting spare element gems and weekly boss materials, each with its
  own switch in the planner's settings; it shows what is converted and the Dust of Azoth or Dream
  Solvent spent.
- The overview's challenges are marked done at full stars, or for Stygian Onslaught a full clear.
- Each anecdote's tips have a "Video guide" link that searches Bilibili for the guide author's
  video.
- Hovering a planner material also shows how many the bag holds in all, before the goals share it.

### Changed

- On wide screens the character, weapon, artifact, bag and planner pages fill the window's width.
- The weapon page opens with cards, and its view buttons are in the same order as the character page's.
- The planner's material icons are larger and closer together.
- Adding a goal leaves out what is already planned, and owned weapons show their refinement.
- Adding a goal lists owned characters and weapons by level, highest first.
- On the daily card, the notes for resin, the realm currency and the transformer sit under their
  values, leaving just the bar in the middle.

### Fixed

- Dropdown menus are translucent like the other popups, and the planner's priority switch looks like
  the ones in Settings.
- Picking an area on the anecdotes page lists only the characters with anecdotes there, with that
  area's counts.
- The add goal dialog and the achievements page's category column keep their size while searching
  or filtering.
- The overview's progress bars are one thickness and the daily card's line up; bar tracks show
  clearly in the light theme.
- In the light theme, borders, boxes inside cards, toggle groups, tags and element icons show
  clearly, and green and amber text is easier to read.
- The artifact and weapon icons on a character's page are colored by rarity, as on their own pages.

## [0.3.0] - 2026-11-22

### Added

- A Planner page under a new Growth group: goals for characters and weapons, what they still need
  from the bag in card order, and what can be raised now; ones not out yet can be planned too.

### Changed

- Hidden achievements show their description too, finished or not.
- Settings can write large numbers in K, M and B instead of the Chinese units.
- Hover tips use the app's own popup instead of the system's.
- Icons sit on the game's rarity colors, easier to tell apart.

### Fixed

- The overview's daily card no longer says "not read" for full resin, reads finished commissions
  on more days, with or without a fixed commission region, and follows them as they are done;
  when it still cannot, hovering the row says what to do.
- Auto sync now links Teyvat.me Capture v1.18.4: spending all resin no longer leaves the old count,
  and the UID, weekly boss discounts and the Aranara list are no longer lost in some cases.

## [0.2.0] - 2026-11-21

### Added

- A Collection page in the side menu, also opened from the overview's anecdotes card.
- Achievements: by category and series, with the game's category icons, counts, primogems and
  versions, and a Bilibili video search for each; unfinished hidden ones keep their description
  covered and can be left out.
- Anecdotes: by character and area, with places, how hidden ones come and what comes first,
  seals, the fewest days the rest take, and a note when the seal reward waits to be claimed.

### Changed

- The account and auto sync share one block at the bottom of the side menu; the theme is set
  in Settings.

### Fixed

- The overview counts 156 anecdotes (155 without Lauma) instead of 161, and says new ones wait
  until the seal reward is claimed.
- Before the first snapshot, the home page shows auto sync's stage once it is on, and the pages
  no longer suggest turning it on again.

## [0.1.1] - 2026-11-21

### Added

- The installed build can move its data to another folder in Settings, and back.
- Restarting while auto sync is connected asks first: syncing resumes after you
  return to the title screen and enter again.
- About and the READMEs link to the QQ group (90376195).

### Changed

- The ascension star no longer shows on a character at level 90/90.
- The home page opens with three lines from the letter under the welcome, and
  without data puts "Start sync" first, with importing a file below.

### Fixed

- Icons with transparent parts no longer show a letter behind them.
- Waiting long at the title screen no longer reads as an outdated Moongazer.

## [0.1.0] - 2026-11-20

### Added

- Account overview, characters, weapons, artifacts and inventory pages; the
  lists have filters.
- Importing Leyline files as snapshots, with what changed since the previous
  one; a file that looks wrong is saved only after you confirm.
- Auto sync while you play: a snapshot at each login and a timeline of what
  changed.
- Several accounts, switched in the side menu, or by auto sync at login.
- A message center for updates and auto sync's messages, Windows
  notifications when auto sync has a problem, and a tray icon.
- An installer and a portable zip; updates download in the background and
  go in when you restart from the app.
- Settings page, light and dark themes, animations, and game icons that
  download when first shown.
- About page with help and feedback, acknowledgments and third-party
  licenses.

[unreleased]: https://github.com/chenxixianming/Starfolio/compare/v0.8.10-alpha2...HEAD
[0.8.10-alpha2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.10-alpha1...v0.8.10-alpha2
[0.8.10-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9...v0.8.10-alpha1
[0.8.9]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8...v0.8.9
[0.8.9-beta3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9-beta2...v0.8.9-beta3
[0.8.9-beta2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9-beta1...v0.8.9-beta2
[0.8.9-beta1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9-alpha3...v0.8.9-beta1
[0.8.9-alpha3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9-alpha2...v0.8.9-alpha3
[0.8.9-alpha2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.9-alpha1...v0.8.9-alpha2
[0.8.9-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8...v0.8.9-alpha1
[0.8.8]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7...v0.8.8
[0.8.8-beta6]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-beta5...v0.8.8-beta6
[0.8.8-beta5]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-beta4...v0.8.8-beta5
[0.8.8-beta4]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-beta3...v0.8.8-beta4
[0.8.8-beta3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-beta2...v0.8.8-beta3
[0.8.8-beta2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-beta1...v0.8.8-beta2
[0.8.8-beta1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-alpha2...v0.8.8-beta1
[0.8.8-alpha2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.8-alpha1...v0.8.8-alpha2
[0.8.8-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7...v0.8.8-alpha1
[0.8.7]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6...v0.8.7
[0.8.7-beta5]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7-beta4...v0.8.7-beta5
[0.8.7-beta4]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7-beta3...v0.8.7-beta4
[0.8.7-beta3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7-beta2...v0.8.7-beta3
[0.8.7-beta2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.7-alpha1...v0.8.7-beta2
[0.8.7-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6...v0.8.7-alpha1
[0.8.6]: https://github.com/chenxixianming/Starfolio/compare/v0.8.4...v0.8.6
[0.8.6-beta6]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-beta5...v0.8.6-beta6
[0.8.6-beta5]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-beta4...v0.8.6-beta5
[0.8.6-beta4]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-beta3...v0.8.6-beta4
[0.8.6-beta3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-beta2...v0.8.6-beta3
[0.8.6-beta2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-beta1...v0.8.6-beta2
[0.8.6-beta1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-alpha2...v0.8.6-beta1
[0.8.6-alpha2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.6-alpha1...v0.8.6-alpha2
[0.8.6-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.5-beta2...v0.8.6-alpha1
[0.8.5-beta2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.5-beta1...v0.8.5-beta2
[0.8.5-beta1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.5-alpha1...v0.8.5-beta1
[0.8.5-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.4...v0.8.5-alpha1
[0.8.4]: https://github.com/chenxixianming/Starfolio/compare/v0.8.4-beta1...v0.8.4
[0.8.4-beta1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.4-alpha1...v0.8.4-beta1
[0.8.4-alpha1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.3...v0.8.4-alpha1
[0.8.3]: https://github.com/chenxixianming/Starfolio/compare/v0.8.2...v0.8.3
[0.8.2]: https://github.com/chenxixianming/Starfolio/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/chenxixianming/Starfolio/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/chenxixianming/Starfolio/compare/v0.7.4...v0.8.0
[0.7.4]: https://github.com/chenxixianming/Starfolio/compare/v0.7.3...v0.7.4
[0.7.3]: https://github.com/chenxixianming/Starfolio/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/chenxixianming/Starfolio/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/chenxixianming/Starfolio/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/chenxixianming/Starfolio/compare/v0.6.3...v0.7.0
[0.6.3]: https://github.com/chenxixianming/Starfolio/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/chenxixianming/Starfolio/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/chenxixianming/Starfolio/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Capybara-sea/moongazer/compare/v0.5.7...v0.6.0
[0.5.7]: https://github.com/Capybara-sea/moongazer/compare/v0.5.6...v0.5.7
[0.5.6]: https://github.com/Capybara-sea/moongazer/compare/v0.5.5...v0.5.6
[0.5.5]: https://github.com/Capybara-sea/moongazer/compare/v0.5.4...v0.5.5
[0.5.4]: https://github.com/Capybara-sea/moongazer/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/Capybara-sea/moongazer/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/Capybara-sea/moongazer/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Capybara-sea/moongazer/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Capybara-sea/moongazer/compare/v0.4.8...v0.5.0
[0.4.8]: https://github.com/Capybara-sea/moongazer/compare/v0.4.7...v0.4.8
[0.4.7]: https://github.com/Capybara-sea/moongazer/compare/v0.4.6...v0.4.7
[0.4.6]: https://github.com/Capybara-sea/moongazer/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/Capybara-sea/moongazer/compare/v0.4.4...v0.4.5
[0.4.4]: https://github.com/Capybara-sea/moongazer/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/Capybara-sea/moongazer/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/Capybara-sea/moongazer/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/Capybara-sea/moongazer/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/Capybara-sea/moongazer/compare/v0.3.5...v0.4.0
[0.3.5]: https://github.com/Capybara-sea/moongazer/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/Capybara-sea/moongazer/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/Capybara-sea/moongazer/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/Capybara-sea/moongazer/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Capybara-sea/moongazer/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Capybara-sea/moongazer/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Capybara-sea/moongazer/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Capybara-sea/moongazer/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Capybara-sea/moongazer/releases/tag/v0.1.0
