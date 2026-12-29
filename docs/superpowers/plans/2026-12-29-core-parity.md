# Core Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Take Tuck from 1.1.2 to 1.2.0. It gains app tray icons with menus, an always-hidden section, three opening modes, hold to peek, macOS-style closing, appearance options, and a one-click takeover from Omarchy's tray.

**Architecture:** Every decision is a pure function in `TuckModel.js` or `AppIconModel.js`, tested in Node. The QML files only measure, bind and run commands. `Tuck.qml` keeps owning the mode, timers, IPC and the revealing strip. App icons and their menus become two new components adapted from Omarchy's `Tray.qml`. Layout changes go through `omarchy bar move`, and settings through `bar.shell.updateEntryInline`.

**Tech Stack:** QML on Quickshell (Omarchy 4.5 shell), ES5-style JS libraries with `.pragma library`, Node 22 `assert` tests, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-13-core-parity-design.md` (approved 2026-12-29). Read it before any task. This plan doesn't repeat its rules, only where each one is built and tested.

## Global Constraints

- Plugin id `tim.tuck`, IPC target `tim.tuck`, version `1.2.0` at the end (Task 10), not before.
- Existing settings keep their names, values and defaults. Invalid values fall back to the default.
- New settings and their defaults, exactly: `alwaysHidden` off, `alwaysHiddenIds` none, `appIcons` none, `autoHideGrace` on, `collapseOnAppSwitch` on, `keepOpenOnExternal` off, `arrowEmoji` none, `fadeEmojiWhenOpen` on, `showDivider` on, `iconSpacing` `default` (`default`, `compact`, `tight`).
- Timings: hover 150 ms open / 450 ms close; auto-hide recheck every 1 s; grace 2 s; app-switch check 0.3 s; peek threshold 0.35 s; emoji fade 45%.
- Built-in displays are names starting `eDP`, `LVDS` or `DSI`.
- Every string a user reads comes from `i18n/en.json`. App-supplied text is shown as plain text only.
- Layout changes only through `omarchy bar move`; `updateEntryInline` only for Tuck's own entry (it overwrites every entry with that id).
- Never edit Hyprland files. Commit as `twodxme <268243679+twodxme@users.noreply.github.com>` with the `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` trailer, on branch `core-parity` cut from `main`. Push only when the user asks.
- Live tests back up `~/.config/omarchy/shell.json` first and restore it after. Live code goes into `~/.config/omarchy/plugins/tim.tuck` only temporarily, and that clone is reset to `origin/main` afterwards (`git -C … checkout -- .`) so `omarchy plugin update` keeps working.

## Review Focus

1. **An app icon with an empty, all-digit or missing id and no title.** The icon should still appear, as tucked, without a saved place, and not crash or share a slot with others. Test in Task 6 (`iconKey`).
2. **Two apps whose ids differ only by digits** (two `chrome_status_icon_N`). They share one place, as the spec says, and both stay visible. Test in Task 6 (`placeOf`).
3. **The tray section rearranged by something other than one drag**, such as several CLI moves or a hand-edited `shell.json`. No widget should flip to hidden by surprise. Listed ids that still exist keep their status, and nothing becomes unreachable. Test in Task 4 (`reconcileHidden`).
4. **A stale id in `alwaysHiddenIds` or `appIcons`**, left by an uninstalled plugin or a quit app. It's ignored when computing the split and dropped the next time Tuck writes that setting. Test in Task 4 (`splitSection`) and Task 1 (`withSetting`).
5. **An app quitting while its menu is open.** The menu should close and stop holding Tuck open. Live check in Task 7, step 6.

---

## File Structure

| File | Responsibility | Task |
|---|---|---|
| `TuckModel.js` | Settings, modes, reveal geometry, the split, closing decisions, emoji trimming | 1–5, 9 |
| `AppIconModel.js` (new) | Icon keys, filtering, places, stock tray import, plain text, icon spacing | 6, 8 |
| `Tuck.qml` | Mode state, timers, IPC, the strip, the arrow | 2–5, 7, 9 |
| `AppIcons.qml` (new) | One row or column of app icons for one place (`shown` or `tucked` or `hidden`) | 7 |
| `AppIconMenu.qml` (new) | An app's menu with submenus, adapted from Omarchy's `Tray.qml` (MIT) | 7 |
| `DividerLine.qml` (new) | A solid or dashed line across the bar | 9 |
| `TuckSettings.qml` | New toggles, the placement list, **Use Tuck instead** | 8, 10 |
| `tests/load.js` (new) | Loads a `.pragma library` file into Node | 1 |
| `tests/model.test.js`, `tests/appicons.test.js` (new), `tests/consistency.test.js` | Node tests | all |
| `.github/workflows/test.yml` | Runs every `tests/*.test.js` | 1 |
| `manifest.json`, `i18n/en.json`, `README.md` | Defaults, schema, strings, docs, changelog | 1, 10 |

---

### Task 0: Probes (throwaway, gate)

Nothing here is kept. The results go in a short note at the end of the spec, under **Probe results**.

**Files:** temporary copies only, in `~/.config/omarchy/plugins/tim.tuck` (reset after).

- [ ] **Step 1: Probe 1, measuring widgets.** Add an IPC function to a temporary copy of `Tuck.qml` that walks `sectionHost`'s descendants and prints, for each ModuleSlot (an item with `widgetKey` and `moduleName`), its id, position and size along the bar. Tuck three widgets (`omarchy bar move omarchy.bluetooth --section tray`, then network, audio) and record: (a) every id is readable, (b) positions follow `layoutConfig.tray` order, and which end index 0 sits at for each `sectionEdge`, (c) values update after `omarchy bar move omarchy.audio --section tray --index 0`.
  Expected: all three hold. **If any fails, stop the plan and tell the user what failed.** The likely fallback is an always-hidden section for app icons only, but that's their call.
- [ ] **Step 2: Probe 2, app icons from a plugin.** In the same copy, add `import Quickshell.Services.SystemTray` and a `Repeater` over `SystemTray.items` that logs each item's `id`, `title`, `status` and `onlyMenu`. Open one menu with a `QsMenuOpener` and log its `children` count.
  Expected: the two Tailscale items list, and the menu has entries. If the import is refused for third-party plugins, stop and tell the user.
- [ ] **Step 3: Restore and record.** Reset the clone, restart the shell, restore `shell.json`, and append the results to the spec. Commit the spec note: `git commit -m "Spec: probe results"`.

---

### Task 1: Settings

**Files:**
- Create: `tests/load.js`
- Modify: `TuckModel.js`, `manifest.json`, `README.md` (settings table only), `tests/model.test.js`, `tests/consistency.test.js`, `.github/workflows/test.yml`

**Interfaces:**
- Produces: `resolve(settings) -> cfg` with the ten new keys; `lastCharacter(text: string) -> string`; `withSetting(settings, id, key, value) -> object` (unchanged signature); `ICON_SPACINGS = ["default", "compact", "tight"]`; `tests/load.js` exporting `load(relativePath) -> exports`.

- [ ] **Step 1: Write the failing tests** in `tests/model.test.js`. Move the loader lines at the top into `tests/load.js` and use `require("./load")("TuckModel.js")`.

```js
const d = m.resolve(undefined)
assert.strictEqual(d.alwaysHidden, false); assert.deepStrictEqual(d.alwaysHiddenIds, [])
assert.deepStrictEqual(d.appIcons, {}); assert.strictEqual(d.autoHideGrace, true)
assert.strictEqual(d.collapseOnAppSwitch, true); assert.strictEqual(d.keepOpenOnExternal, false)
assert.strictEqual(d.arrowEmoji, ""); assert.strictEqual(d.fadeEmojiWhenOpen, true)
assert.strictEqual(d.showDivider, true); assert.strictEqual(d.iconSpacing, "default")
// junk
const j = m.resolve({ alwaysHiddenIds: ["a.b", 7, "", "a.b", "c.d"], appIcons: { k: "shown", x: "tucked", y: "nope", z: 3 }, iconSpacing: "wide", arrowEmoji: 5 })
assert.deepStrictEqual(j.alwaysHiddenIds, ["a.b", "c.d"])
assert.deepStrictEqual(j.appIcons, { k: "shown" })
assert.strictEqual(j.iconSpacing, "default"); assert.strictEqual(j.arrowEmoji, "")
assert.deepStrictEqual(m.resolve({ appIcons: ["x"] }).appIcons, {})
// emoji: only the last character typed is kept, whole clusters survive
assert.strictEqual(m.lastCharacter("ab"), "b")
assert.strictEqual(m.lastCharacter("x🙂"), "🙂")
assert.strictEqual(m.lastCharacter("👍🏽"), "👍🏽")
assert.strictEqual(m.lastCharacter("a👨‍👩‍👧"), "👨‍👩‍👧")
assert.strictEqual(m.lastCharacter("🇺🇸🇯🇵"), "🇯🇵")
assert.strictEqual(m.lastCharacter("1️⃣"), "1️⃣")
assert.strictEqual(m.lastCharacter("❤️"), "❤️")
assert.strictEqual(m.lastCharacter(""), "")
assert.strictEqual(m.resolve({ arrowEmoji: "ab🙂" }).arrowEmoji, "🙂")
```

In `tests/consistency.test.js`: the schema covers every setting except the two data keys, so replace the second `deepStrictEqual` with one that compares `defaults` minus `alwaysHiddenIds` and `appIcons`. Add `field("iconSpacing").options` equal to `m.ICON_SPACINGS`. The README check then requires all ten new rows.

- [ ] **Step 2: Run.** `node tests/model.test.js` → FAIL on `alwaysHidden`.
- [ ] **Step 3: Implement** the new keys in `resolve`, plus `ICON_SPACINGS` and `lastCharacter` in `TuckModel.js`. `lastCharacter` walks code points from the end and joins a cluster while the next one in is U+200D, U+FE0F, U+20E3, U+1F3FB–U+1F3FF or U+0300–U+036F, or completes a pair of regional indicators (U+1F1E6–U+1F1FF). QML's JS has no `Intl.Segmenter`, so don't use it. Then add the eight user-facing settings to `manifest.json` (`defaults` and `schema`, types `boolean`/`enum`/`string`) and both data keys to `defaults` only. Add their rows to the README settings table, worded from the spec.
- [ ] **Step 4: Make CI run every test file.** Replace the two `node tests/…` lines in `test.yml` with `for f in tests/*.test.js; do node "$f" || exit 1; done`, and update the README **Develop** block to match.
- [ ] **Step 5: Run.** `for f in tests/*.test.js; do node "$f" || exit 1; done && omarchy plugin validate .` → all ok, exit 0.
- [ ] **Step 6: Commit** `"Settings for core parity"`.

---

### Task 2: Modes, middle-click, peek and IPC

**Files:** Modify `TuckModel.js`, `Tuck.qml`, `tests/model.test.js`.

**Interfaces:**
- Consumes: `cfg.alwaysHidden` (Task 1).
- Produces:
  - `MODES = ["collapsed", "open", "all"]`.
  - `nextMethod(modes: string[], action: "toggle"|"all", alwaysHidden: bool) -> "collapse"|"expand"|"expandAll"`. One answer for every bar; this replaces `toggleMethod`.
  - `peekReleaseCloses(collapsedAtPress: bool, heldMs: number) -> bool`.
  - In `Tuck.qml`: `property string mode` and `readonly property bool expanded: mode !== "collapsed"`, plus the methods `collapse()`, `expand()` (stays in `all`) and `expandAll()`. IPC gains `all()`, `press()` and `release()`.

- [ ] **Step 1: Write the failing tests.** Replace the `toggleMethod` block:

```js
assert.strictEqual(m.nextMethod(["collapsed"], "toggle", true), "expand")
assert.strictEqual(m.nextMethod(["open"], "toggle", true), "collapse")
assert.strictEqual(m.nextMethod(["all", "collapsed"], "toggle", true), "collapse")
assert.strictEqual(m.nextMethod(["collapsed"], "all", true), "expandAll")
assert.strictEqual(m.nextMethod(["open"], "all", true), "expandAll")
assert.strictEqual(m.nextMethod(["all"], "all", true), "expand")
assert.strictEqual(m.nextMethod(["open", "all"], "all", true), "expand")
assert.strictEqual(m.nextMethod(["collapsed"], "all", false), "expand")   // section off: acts as a click
assert.strictEqual(m.nextMethod(["open"], "all", false), "collapse")
assert.strictEqual(m.nextMethod([], "toggle", true), "expand")
assert.strictEqual(m.peekReleaseCloses(true, 351), true)
assert.strictEqual(m.peekReleaseCloses(true, 350), false)
assert.strictEqual(m.peekReleaseCloses(false, 2000), false)
```

- [ ] **Step 2: Run** → FAIL (`nextMethod` is not a function).
- [ ] **Step 3: Implement** `nextMethod` and `peekReleaseCloses`, and remove `toggleMethod` and its export.
- [ ] **Step 4: Wire `Tuck.qml`.** `expanded` becomes read-only from `mode`, and the hover-mode handlers from 1.1.2 keep working through it. In the arrow's `onPressed`, the right button opens settings, middle sends `"all"`, and anything else sends `"toggle"`, through one `act(action)` that honours `syncMonitors` as `clickToggle` does today. IPC: `toggle` and `all` use `nextMethod` over `bar.moduleWidgets(moduleName)`, and `expand`/`collapse` broadcast as today. `press()` records `peekCollapsedAtPress = !expanded` and the time, then does `toggle`. `release()` broadcasts `collapse` when `peekReleaseCloses(...)` says so. The existing drag/panel hold only ever lifts `collapsed` to the open look (`open: expanded || holdOpen`), never to `all`.
- [ ] **Step 5: Run** the tests → ok. **Live:** load a temporary copy (see Global Constraints) and check that `omarchy-shell tim.tuck all`, `toggle`, `press`/`release` with a 0.1 s and a 1 s gap, and a middle click all do what the spec's Modes table says. `mode` is visible through a temporary `tState`-style IPC hook that isn't committed.
- [ ] **Step 6: Commit** `"Three modes, middle-click and peek"`.

---

### Task 3: Revealing from the near end

**Files:** Modify `TuckModel.js`, `Tuck.qml`, `tests/model.test.js`.

**Interfaces:**
- Consumes: `mode` (Task 2).
- Produces:
  - `revealTarget(mode, holdOpen, tuckedLength, fullLength) -> number`: 0 / tucked / full; `holdOpen` lifts only `collapsed` to tucked.
  - `revealGeometry(towardEnd: bool, chevronLength, revealLength, stripLength) -> { chevronAt, clipAt, stripAt }`, all along the bar in widget coordinates; `stripAt` is relative to the clip.
  - In `Tuck.qml`: `property real revealLength` (animated, replacing `revealProgress * sectionExtent`), `tuckedLength`, `fullLength`.

- [ ] **Step 1: Write the failing tests.**

```js
assert.strictEqual(m.revealTarget("collapsed", false, 60, 100), 0)
assert.strictEqual(m.revealTarget("collapsed", true, 60, 100), 60)
assert.strictEqual(m.revealTarget("open", false, 60, 100), 60)
assert.strictEqual(m.revealTarget("all", false, 60, 100), 100)
// opening past the arrow: arrow fixed at 0, strip's near end at the clip start
assert.deepStrictEqual(m.revealGeometry(true, 20, 60, 100), { chevronAt: 0, clipAt: 20, stripAt: 0 })
// opening before it: the arrow rides the clip's end, the strip's near end sits at the clip end
assert.deepStrictEqual(m.revealGeometry(false, 20, 60, 100), { chevronAt: 60, clipAt: 0, stripAt: -40 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 0, 100), { chevronAt: 0, clipAt: 0, stripAt: -100 })
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** both functions. In `Tuck.qml`, the strip is an Item holding, near to far, `[tucked icons][sectionArea][hidden icons]`. The two icon rows are empty until Task 7, and the dividers come in Task 9. Mirror the order when `!towardEnd`, and lay it out along the bar's axis for vertical bars. `tuckedLength` is the length from the near end through the split, using Task 4's split, which counts the whole section as tucked until then. `fullLength` is the whole strip. `sectionShown` keeps using `shownSpan` with the section's rectangle inside the clip. The `animate` setting and `Style.duration(180/120)` stay as they are, applied to `revealLength`.
- [ ] **Step 4: Run** the tests. **Live:** on a top bar and then a left bar (`omarchy bar position left`), with `openToward` set to `start` and to `end`, open/close with three tucked widgets. Screenshot each and compare against 1.1.2's look in the README images: the same placement, and the drop outline appears only over the visible part while dragging.
- [ ] **Step 5: Commit** `"Reveal from the arrow outward"`.

---

### Task 4: Always-hidden widgets

**Files:** Modify `TuckModel.js`, `Tuck.qml`, `TuckSettings.qml` (Untuck only), `tests/model.test.js`.

**Interfaces:**
- Consumes: Task 0's probe 1 findings (how to read slots, and which end index 0 is), `revealGeometry` (Task 3), `cfg.alwaysHidden`/`alwaysHiddenIds` (Task 1).
- Produces:
  - `splitSection(slots: [{id, length}] near→far, hiddenIds: string[], enabled: bool) -> { tucked: string[], hidden: string[], tuckedLength: number, hiddenLength: number }`. The hidden part is the unbroken run of listed ids from the far end; with `enabled` false, nothing is hidden.
  - `movedId(oldOrder: string[], newOrder: string[]) -> string|null`. It returns the one id whose move explains the change, a new id, or null.
  - `reconcileHidden(oldOrder, newOrder, hiddenIds) -> string[]`. It applies the spec's drag rules to the moved id, keeps others whose ids still exist, and returns them in near→far order.
  - `placeCommands(id, toHidden: bool, order: string[] near→far, hiddenIds, nearIsIndexZero: bool) -> string[][]`. These are the `omarchy bar move <id> --section tray --index <n>` argv lists that put the widget at the split.
  - `flipCommands(order, hiddenIds, nearIsIndexZero) -> string[][]` moves listed widgets to the new far end, in order.
  - In `Tuck.qml`: `readonly property var sectionSlots` (measured, near→far), `readonly property var split`, `function setWidgetPlace(id, place)`.

- [ ] **Step 1: Write the failing tests.**

```js
const slots = [{ id: "a", length: 10 }, { id: "b", length: 10 }, { id: "c", length: 10 }, { id: "d", length: 10 }]
assert.deepStrictEqual(m.splitSection(slots, ["c", "d"], true), { tucked: ["a", "b"], hidden: ["c", "d"], tuckedLength: 20, hiddenLength: 20 })
assert.deepStrictEqual(m.splitSection(slots, ["b", "d"], true).hidden, ["d"])            // b is outside the run
assert.deepStrictEqual(m.splitSection(slots, ["c", "d"], false).hidden, [])
assert.deepStrictEqual(m.splitSection(slots, ["gone.plugin", "d"], true).hidden, ["d"])  // stale id ignored
assert.deepStrictEqual(m.splitSection([], ["x"], true), { tucked: [], hidden: [], tuckedLength: 0, hiddenLength: 0 })
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "c", "b"]) !== null, true)
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "b", "c", "n"]), "n")
assert.strictEqual(m.movedId(["a", "b", "c", "d"], ["d", "c", "b", "a"]), null)
// drag rules (near→far order; hidden run at the far end)
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "a", "d"], ["c", "d"]), ["c", "a", "d"])             // dropped between c and d: hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "d", "a"], ["c", "d"]), ["c", "d", "a"])   // beyond the last: hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "a", "b", "c"], ["c", "d"]), ["c"])             // hidden among tucked: tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "a", "c", "d"], ["c", "d"]), ["c", "d"])        // at the split, was tucked: stays
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d", "c"], ["c", "d"]), ["d", "c"])        // reorder inside hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["a", "b", "n", "c"], ["c"]), ["c"])                         // new arrival at the split: tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "c", "b", "a"], ["c", "d"]), ["c", "d"])        // not one drag: keep listed ids
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["a", "b"], ["c"]), [])                                      // untucked: dropped
```

Add `placeCommands` cases for both `nearIsIndexZero` values: hiding `a` from `["a","b","c","d"]` with hidden `["c","d"]` gives one argv list moving `a` to just before `c`. Add `flipCommands` cases too, and an `untuckCommand` test asserting that untucking also yields the new `alwaysHiddenIds` without those ids (extend its return to `{ argv, hiddenIds }`, and update the existing tests and `TuckSettings.qml`'s caller).

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the five functions. Then, in `Tuck.qml`, measure `sectionSlots` from `sectionHost` exactly as probe 1 did, and re-derive it when `layoutConfig.tray` or any slot's size changes. If the measured ids don't match `tuckedIds`, set `split` to everything tucked and log `tim.tuck: can't measure the tray section; treating every widget as tucked` once. When `layoutConfig.tray` changes, write `reconcileHidden(...)` with `setSetting("alwaysHiddenIds", …)` if it differs. On a change of `towardEnd`, run `flipCommands` through a `Process`, the way `untuck` runs today. `setWidgetPlace` writes the id list first, then runs `placeCommands`.
- [ ] **Step 4: Run** the tests. **Live** (`alwaysHidden true`, four tucked widgets): hide one from IPC-driven settings (a temporary hook calling `setWidgetPlace`), then check `toggle` shows only tucked ones and `all` shows all. Drag-equivalents through `omarchy bar move --index` for the four drop cases: check `alwaysHiddenIds` in `shell.json` after each. Switch `openToward` and check the hidden ones moved to the new far end. Untuck all and check the list is empty.
- [ ] **Step 5: Commit** `"Always-hidden widgets"`.

---

### Task 5: Closing

**Files:** Modify `TuckModel.js`, `Tuck.qml`, `tests/model.test.js`.

**Interfaces:**
- Consumes: `mode`/`expanded` (Task 2), `holdOpen` and `settingsOpen` (existing), and an app menu's hold, which Task 7 adds as `appMenuOpen`.
- Produces:
  - `autoHideDue({ openedAt, now, seconds, held, lastHeldAt, grace }) -> bool`. It's due once `now - openedAt >= seconds*1000`, nothing holds, and, with `grace` and a `lastHeldAt` at or after the deadline, `now - lastHeldAt >= 2000`.
  - `appSwitchCloses({ openOn, enabled, previousApp, app, held, grace, pointerAwayMs }) -> bool`. It's false in hover mode, when disabled, for the same or empty app (the bar or nothing focused), when held, or with grace and `pointerAwayMs < 2000`.
  - `isBuiltInScreen(name) -> bool`.
  - `closesByItself(keepOpenOnExternal, screenName) -> bool`.

- [ ] **Step 1: Write the failing tests.**

```js
const base = { openedAt: 0, seconds: 10, held: false, lastHeldAt: null, grace: true }
assert.strictEqual(m.autoHideDue({ ...base, now: 9999 }), false)
assert.strictEqual(m.autoHideDue({ ...base, now: 10000 }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 15000, held: true }), false)
assert.strictEqual(m.autoHideDue({ ...base, now: 13000, lastHeldAt: 12000 }), false)    // inside the 2 s grace
assert.strictEqual(m.autoHideDue({ ...base, now: 14000, lastHeldAt: 12000 }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 13000, lastHeldAt: 12000, grace: false }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 10500, lastHeldAt: 5000 }), true)      // held only before the deadline: no grace
const sw = { openOn: "click", enabled: true, previousApp: "firefox", app: "kitty", held: false, grace: true, pointerAwayMs: 5000 }
assert.strictEqual(m.appSwitchCloses(sw), true)
assert.strictEqual(m.appSwitchCloses({ ...sw, app: "firefox" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, app: "" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, openOn: "hover" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, enabled: false }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, held: true }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, pointerAwayMs: 1999 }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, pointerAwayMs: 0, grace: false }), true)
for (const n of ["eDP-1", "LVDS-1", "DSI-1"]) assert.strictEqual(m.isBuiltInScreen(n), true)
for (const n of ["HDMI-A-1", "DP-2", "HEADLESS-2", ""]) assert.strictEqual(m.isBuiltInScreen(n), false)
assert.strictEqual(m.closesByItself(true, "HDMI-A-1"), false)
assert.strictEqual(m.closesByItself(true, "eDP-1"), true)
assert.strictEqual(m.closesByItself(false, "HDMI-A-1"), true)
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** In `Tuck.qml`, replace the click-mode auto-hide `Timer` with:
  - one `Timer` (`interval: 1000`, repeating) that runs only while expanded in click mode with `autoHide` on, and closes when `autoHideDue` says so;
  - `openedAt` set when `mode` leaves `collapsed`, and `lastHeldAt` updated while held. "Held" is the pointer inside, `holdOpen`, `settingsOpen` or `appMenuOpen`; `appMenuOpen` is false until Task 7.

  App switches: watch `ToplevelManager.activeToplevel` (`import Quickshell.Wayland`), using its `appId`. On a change, start a 300 ms one-shot that evaluates `appSwitchCloses`. If only the pointer grace blocks it, re-check when `pointerAwayMs` reaches 2000. Track `pointerLeftAt` from `pointerInside`. Gate both closers with `closesByItself(cfg.keepOpenOnExternal, QsWindow.window.screen.name)`. Hover mode is unchanged.
- [ ] **Step 4: Run** the tests. **Live:** set `autoHideSeconds 3` and open from IPC. It should close at 3 s, but stay while the pointer is over it (move the cursor with `hyprctl dispatch 'hl.dsp.cursor.move({x=…,y=…})'`). Once the pointer leaves after the deadline, it closes 2 s later. Then open and focus another app with `hyprctl dispatch` focus to a different window class: it closes about 0.3 s after the pointer has been away 2 s. Switching between two windows of the same app doesn't close it. With `keepOpenOnExternal true`, `hyprctl output create headless`: the headless bar stays open while eDP closes, then remove the output.
- [ ] **Step 5: Commit** `"Close like Tuck for macOS"`.

---

### Task 6: App icon model

**Files:** Create `AppIconModel.js`, `tests/appicons.test.js`. Modify `tests/consistency.test.js` (string scan covers the new file).

**Interfaces:**
- Produces:
  - `iconKey(item: {id, title}) -> string`. This is the id with digits removed and trimmed, else the title the same way, else `""`.
  - `placeOf(key, appIcons) -> "shown"|"tucked"|"hidden"`. An empty key is `"tucked"`.
  - `ownedByOmarchy(item, layout) -> bool`, ported from Omarchy's `TrayModel.js` (MIT, with attribution).
  - `visibleItems(items, layout, statusPassive) -> items`, which drops passive and Omarchy-owned items.
  - `byPlace(items, appIcons, alwaysHidden: bool) -> { shown, tucked, hidden }`, where hidden counts as tucked when `alwaysHidden` is off.
  - `withPlace(appIcons, key, place) -> object`. `"tucked"` deletes the key, and an empty key returns `appIcons` unchanged.
  - `plainText(value, max = 200) -> string`. It removes control characters (U+0000–U+001F, U+007F–U+009F), collapses whitespace, trims and caps the length. Omarchy's bar tooltip is already `Text.PlainText` (Bar.qml), so no entity escaping, which would show up literally.
  - `iconExtent(spacing, slot, iconSize) -> number`: `default` gives `slot`; `compact` and `tight` give `max(iconSize + 2, round(slot × 0.85))` and `max(iconSize + 2, round(slot × 0.7))`.

- [ ] **Step 1: Write the failing tests** (`tests/appicons.test.js`, loading via `require("./load")("AppIconModel.js")`).

```js
assert.strictEqual(a.iconKey({ id: "chrome_status_icon_12", title: "x" }), "chrome_status_icon_")
assert.strictEqual(a.iconKey({ id: "123", title: "Discord 2" }), "Discord")
assert.strictEqual(a.iconKey({ id: "", title: "" }), "")
assert.strictEqual(a.iconKey({}), "")
assert.strictEqual(a.placeOf("", { "": "shown" }), "tucked")
assert.strictEqual(a.placeOf("k", { k: "hidden" }), "hidden")
assert.strictEqual(a.placeOf("k", {}), "tucked")
const it = (id, extra) => Object.assign({ id, title: "", status: 1 }, extra)
const twins = [it("chrome_status_icon_1"), it("chrome_status_icon_2")]
const sorted = a.byPlace(twins, { chrome_status_icon_: "shown" }, true)
assert.strictEqual(sorted.shown.length, 2)
assert.deepStrictEqual(a.byPlace([it("x")], { x: "hidden" }, false).tucked.length, 1)
assert.strictEqual(a.visibleItems([it("p", { status: 0 }), it("localsend_77"), it("ok")], {}, 0).length, 1)
assert.strictEqual(a.ownedByOmarchy(it("dropbox"), { right: [{ id: "omarchy.dropbox" }] }), true)
assert.strictEqual(a.ownedByOmarchy(it("dropbox"), { right: [] }), false)
assert.deepStrictEqual(a.withPlace({ k: "shown" }, "k", "tucked"), {})
assert.deepStrictEqual(a.withPlace({}, "", "shown"), {})
assert.strictEqual(a.plainText("  <b>Hi</b>\n\tthere\u0007 "), "<b>Hi</b> there")
assert.strictEqual(a.plainText("x".repeat(300)).length, 200)
assert.strictEqual(a.iconExtent("default", 30, 16), 30)
assert.strictEqual(a.iconExtent("compact", 30, 16), 26)
assert.strictEqual(a.iconExtent("tight", 30, 16), 21)
assert.strictEqual(a.iconExtent("tight", 18, 16), 18)
```

- [ ] **Step 2: Run** `node tests/appicons.test.js` → FAIL (file missing).
- [ ] **Step 3: Implement** `AppIconModel.js` (`.pragma library`, `module.exports` guard like `TuckModel.js`, attribution comment above `ownedByOmarchy`). Add `AppIconModel.js` to the code scanned in `tests/consistency.test.js`.
- [ ] **Step 4: Run** all tests → ok.
- [ ] **Step 5: Commit** `"App icon model"`.

---

### Task 7: App icons and their menus on the bar

**Files:** Create `AppIcons.qml`, `AppIconMenu.qml`. Modify `Tuck.qml`, `README.md` (credits line).

**Interfaces:**
- Consumes: `AppIconModel` (Task 6); the strip slots for icons (Task 3); `appMenuOpen` (Task 5); probe 2's findings.
- Produces:
  - `AppIcons.qml { required property Item tuck; required property var items; property real extent }`, exposing `readonly property real length`.
  - `AppIconMenu.qml { required property Item tuck; property var item; property Item anchorItem; property bool open }`, closed through `close()`.
  - In `Tuck.qml`: `readonly property var appItems` (from `SystemTray.items` through `visibleItems`/`byPlace`), and `property bool appMenuOpen`.

- [ ] **Step 1: Build `AppIcons.qml`.** It's a Row or Column by `tuck.vertical`, with one cell per item `iconExtent` long. Each cell holds Quickshell's `IconImage` source, `trayIconSource`-style, tinted with the bar's text color when `iconIsSymbolic` (port both helpers from Omarchy's `Tray.qml`). The cell's MouseArea follows the spec's App icons clicks exactly. Tooltips go through `tuck.bar.showTooltip(cell, AppIconModel.plainText(item.tooltipTitle || item.title || item.id))`. Hide/show with no animation of its own; the strip clip does it.
- [ ] **Step 2: Build `AppIconMenu.qml`** by adapting Omarchy's tray menu code (`Tray.qml`: `submenuStack`, `enterSubmenu`, `leaveSubmenu`, `resetTrayMenu`, the 250 ms `menuLevelSettling` guard and the row delegates). It's a `PopupCard` owned like the settings popup, with every label `Text.PlainText`. Put an attribution header at the top of the file: `Adapted from Omarchy's plugins/bar/widgets/Tray.qml (MIT, © Basecamp/Omarchy contributors)`. The menu closes when its item leaves `SystemTray.items`.
- [ ] **Step 3: Place them in the strip.** The shown icons go beside the arrow, outside the clip, always visible. Tucked icons go at the strip's near end, and hidden icons at its far end. `tuckedLength`/`fullLength` (Task 3) now include their `length`. `appMenuOpen` holds Tuck at least at the mode it was in. While `trayConflict` is true, the icon rows get `items: []` (the spec's "no icon twice").
- [ ] **Step 4: Live, with the stock tray disabled** (as on this machine): the Tailscale icon shows tucked. Then check left-click, right-click menu, a submenu, middle-click and wheel. Next, `omarchy bar set tim.tuck appIcons '{"tailscale":"shown"}' --json` (with the key from `iconKey`) moves it beside the arrow, and `"hidden"` with `alwaysHidden true` shows it only in `all`. Check it on a left bar too.
- [ ] **Step 5: Live, Review Focus 5:** open Tailscale's menu, then `systemctl --user restart` whatever runs the tray item (or kill and relaunch `tailscale systray`). The menu closes, and Tuck auto-hides on schedule afterwards.
- [ ] **Step 6: Commit** `"App icons and menus in Tuck"`. The README credit line ships here.

---

### Task 8: Use Tuck instead

**Files:** Modify `AppIconModel.js`, `TuckSettings.qml`, `Tuck.qml`, `tests/appicons.test.js`.

**Interfaces:**
- Consumes: `bar.layoutConfig` (to find the `omarchy.tray` entry and its `pinned`/`hidden` raw-id arrays), `withPlace`/`iconKey` (Task 6), `setSetting` (existing).
- Produces:
  - `importStockTray(trayEntry) -> { appIcons: object, alwaysHidden: bool }`.
  - In `Tuck.qml`: `stockTrayEntry` (or null), plus `function useTuckInstead()`.
  - In `TuckSettings.qml`: the button and its error text.

- [ ] **Step 1: Write the failing test.**

```js
assert.deepStrictEqual(a.importStockTray({ id: "omarchy.tray", pinned: ["nm-applet"], hidden: ["steam_3", "nm-applet"] }),
  { appIcons: { "nm-applet": "shown", "steam_": "hidden" }, alwaysHidden: true })   // hidden wins over pinned
assert.deepStrictEqual(a.importStockTray({ id: "omarchy.tray" }), { appIcons: {}, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray(null), { appIcons: {}, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray({ pinned: "x", hidden: [5, ""] }), { appIcons: {}, alwaysHidden: false })
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `importStockTray`, keying each raw id through `iconKey({ id })`. `useTuckInstead()` merges the result into Tuck's own `appIcons`, keeping Tuck's existing entries. It turns on `alwaysHidden` if the import says so and saves in one `updateEntryInline` call, then runs `["omarchy", "plugin", "disable", "omarchy.tray"]` in a `Process`. A nonzero exit shows its stderr under the warning in settings. Add the button beside the existing warning.
- [ ] **Step 4: Run** the tests. **Live:** `omarchy plugin enable omarchy.tray --section right --index 0`, then `omarchy bar set omarchy.tray hidden '["tailscale"]' --json` (the raw id from probe 2). Open settings and trigger `useTuckInstead` through a temporary hook. Afterwards `omarchy.tray` is disabled, `appIcons` holds the key as `hidden` and `alwaysHidden` is on. Restore `shell.json` and re-disable the stock tray as the user had it.
- [ ] **Step 5: Commit** `"Use Tuck instead of Omarchy's tray"`.

---

### Task 9: Appearance

**Files:** Create `DividerLine.qml`. Modify `TuckModel.js`, `Tuck.qml`, `tests/model.test.js`.

**Interfaces:**
- Consumes: `cfg` (Task 1), `mode` (Task 2), the strip (Task 3), `split` (Task 4), `appItems` (Task 7).
- Produces:
  - `DividerLine.qml { property bool dashed; property bool vertical; property color color }`.
  - `arrowText(cfg, towardEnd, open) -> string`, which is the emoji when set, else `glyph(...)`.
  - `arrowOpacity(cfg, open) -> number`, which is 0.45 for an emoji while open with fade on, else 1.
  - `countShown(tuckedWidgets, tuckedIcons) -> number`.
  - `hasHiddenContent(tuckedCount, hiddenCount) -> bool`.

- [ ] **Step 1: Write the failing tests.**

```js
const e = m.resolve({ arrowEmoji: "🦊" })
assert.strictEqual(m.arrowText(e, true, false), "🦊")
assert.strictEqual(m.arrowText(m.resolve({}), false, false), "")
assert.strictEqual(m.arrowOpacity(e, true), 0.45)
assert.strictEqual(m.arrowOpacity(e, false), 1)
assert.strictEqual(m.arrowOpacity(m.resolve({ arrowEmoji: "🦊", fadeEmojiWhenOpen: false }), true), 1)
assert.strictEqual(m.arrowOpacity(m.resolve({}), true), 1)
assert.strictEqual(m.countShown(2, 3), 5)
assert.strictEqual(m.hasHiddenContent(0, 0), false)
assert.strictEqual(m.hasHiddenContent(0, 1), true)
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** The solid `DividerLine` sits between the arrow and the strip, visible while open with `showDivider` on. The dashed one sits at the split and shows only in `all`, regardless of `showDivider`. Both are 1 px, 60% of the bar's thickness, in the bar's text colour at 35% opacity. The emoji renders in a plain `Text` (`PlainText`, `Style.bar.iconFont`), because `BarIconButton`'s optical glyph would tint it. Keep the button for clicks by setting its `text` to `""` and overlaying the `Text`. `showCount` uses `countShown`, and `hideWhenEmpty` uses `hasHiddenContent`. Shown icons stay visible even when the arrow hides.
- [ ] **Step 4: Run** the tests. **Live:** screenshots, top and left. Check the divider in `open` and the dashed line in `all`, and that `arrowEmoji "🦊"` stays full colour, then dims while open. Check `iconSpacing tight` narrows the app icons, and that the count includes app icons.
- [ ] **Step 5: Commit** `"Divider lines, emoji arrow and spacing"`.

---

### Task 10: Settings popup, strings, docs, version

**Files:** Modify `TuckSettings.qml`, `i18n/en.json`, `README.md`, `manifest.json` (version), `tests/consistency.test.js`.

**Interfaces:**
- Consumes: everything above: `setWidgetPlace` (Task 4), `withPlace` and `appItems` (Tasks 6–7), `useTuckInstead` (Task 8).

- [ ] **Step 1: Write the failing test.** In `tests/consistency.test.js`, add the place keys to the used set the way icon styles are added, `for (const p of ["shown", "tucked", "hidden"]) used.add("settings.place." + p)`, and assert `manifest.version === "1.2.0"`.
- [ ] **Step 2: Run** → FAIL (version, missing strings).
- [ ] **Step 3: Implement** the popup:
  - **Behavior:** **Tuck away on app switch**, **Wait a moment before tucking away** (`autoHideGrace`), **Stay open on external displays**.
  - **Look:** **Arrow emoji** (a text field, trimmed with `lastCharacter` on change), **Dim the emoji while open**, **Divider line**, **Icon spacing**.
  - **Always-hidden section:** the `alwaysHidden` toggle.
  - **Placement list**, replacing "Tucked widgets": every app icon and tucked widget, each with a three-way `ButtonGroup` (Shown/Tucked/Always hidden for icons; Tucked/Always hidden plus **Untuck** for widgets). Always hidden appears only with `alwaysHidden` on. Under the icons, add the note that Omarchy's bar can't drag app icons, so they're placed here.
  - **Hotkey line:** add `all` and the peek binding.

  Write every string in `en.json`, in the voice of the existing ones.
- [ ] **Step 4: README and changelog.** Cover the modes, peek binding (the spec's `o.bind_hold` block verbatim), app icons, always-hidden section and **Use Tuck instead**. Replace the 1.1.2 "Tuck holds bar widgets, not app tray icons" paragraph. Write a **1.2.0** changelog entry naming the three changes people notice without touching anything: app icons appear in Tuck if they don't use the stock tray, a divider line shows while open, and Tuck closes when they switch apps. Set `"version": "1.2.0"`.
- [ ] **Step 5: Run** all tests and `omarchy plugin validate .` → ok, exit 0.
- [ ] **Step 6: Commit** `"Settings, strings and docs for 1.2.0"`.

---

### Task 11: Full live pass

**Files:** none committed, except a screenshot refresh for `docs/settings.png` if the popup changed.

- [ ] **Step 1:** Back up `shell.json`, load the branch into the plugin clone, and restart the shell.
- [ ] **Step 2:** Walk the spec's **Testing → Live** list: top and left bars, both directions, app menus with submenus, dragging in, out and across the split (by hand where `omarchy bar move` can't stand in, or report it untested), takeover, peek, and app switching. Use a headless monitor for `syncMonitors` and `keepOpenOnExternal`. Note anything not exercised, with the reason.
- [ ] **Step 3:** Restore `shell.json`, reset the plugin clone to `origin/main`, restart the shell, and confirm `omarchy-shell shell ping` and `git -C ~/.config/omarchy/plugins/tim.tuck status --short` is empty.
- [ ] **Step 4:** Report results to the user. Push, merge, tag and release only when they ask.
