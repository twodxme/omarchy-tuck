# Core parity with Tuck for macOS: design

Sub-project 1 of 4. Status: approved 2026-12-29. Compared against macos-tuck 1.4.21 (`d56d181`), omarchy-tuck 1.1.2 and Omarchy 4.5.0-3.

## Goal

Everything someone can do with Tuck for macOS, they can do on Omarchy, through native equivalents and without switches that do nothing. This part brings over the base the rest needs: app icons, the always-hidden section, and how Tuck opens, closes and looks.

Decided so far:

- Tuck replaces Omarchy's stock tray and holds app tray icons as well as bar widgets.
- Tuck stays one `bar-widget` plugin on Omarchy's own bar.
- Middle-click shows everything. There's no Alt-click: Omarchy tells a widget which button was pressed, not which keys were held.
- New settings default as on macOS, for people who update too.
- If measuring widgets fails (probe 1), work stops and the user decides what happens next.

## The four parts

| Part | Covers |
|---|---|
| **1. Core** (this spec) | App icons and their menus, always-hidden section, hold to peek, closing behavior, appearance, taking over from the stock tray |
| **2. Menu and tracking** | Right-click menu, quick open, nicknames, per-item shortcuts, new-icon peek, show for a while, suggestions, the front app's icons |
| **3. Layouts and Clean Bar** | Saved layouts, rules, weekly tidy-up, Clean Bar, Clean Bar while mirroring |
| **4. Support** | Backup, first-run guide, what's new, Check for Problems, diagnostics, five more languages |

Left out everywhere, because they only work around macOS: Accessibility permission and repair, the « button workarounds (including pausing during calls), hiding macOS's own icons, filling the bar on displays without a notch, the notch warning, launch at login, notarization and signing. `omarchy plugin update` replaces the built-in updater.

## What goes where

Each app icon has one place: **shown**, **tucked** (the default) or **always hidden**. Each widget is on the bar, tucked, or always hidden.

With the arrow at the right, from the far end inward:

```
[hidden icons][hidden widgets] ┊ [tucked widgets][tucked icons] | ‹ [shown icons]
```

`┊` is the dashed divider, `|` the solid one, `‹` the arrow. The order mirrors when Tuck opens toward the end, and runs top to bottom on a vertical bar.

## Modes

| Mode | Shows |
|---|---|
| `collapsed` | Shown icons and the arrow |
| `open` | Also the tucked part |
| `all` | Also the always-hidden part |

- **Click, or IPC `toggle`:** `collapsed` to `open`; `open` or `all` to `collapsed`.
- **Middle-click, or IPC `all`:** `all` to `open`; anything else to `all`. With the always-hidden section off, it acts as a click.
- **IPC `expand`:** to `open`, or stays in `all`.
- A widget drag or a tucked item's open panel holds a collapsed Tuck at `open`, as today. It never reveals the always-hidden part.

`syncMonitors` applies to clicks in every mode. IPC always reaches every monitor. As in 1.1.2, a toggle decides once and sends every bar to the same mode, so bars that drifted apart can't swap.

## Revealing

Tucked and hidden content forms one strip with its near end fixed beside the arrow. A clip over it grows from the arrow: to the tucked length in `open`, to the full length in `all`. Today's strip is anchored at its far end, which can't show the near part alone.

`sectionShown` reports only the part of Omarchy's `tray` section inside the clip, so Omarchy's drop outline and drop target never cover hidden widgets.

## Always-hidden widgets

Omarchy has one `tray` section, so Tuck splits it. `alwaysHiddenIds` lists the hidden widgets, which sit together at the section's far end. Tuck finds the split by measuring the widgets Omarchy placed in `sectionHost`.

The hidden part is the unbroken run of listed widgets from the far end. A listed widget outside that run counts as tucked.

- **From settings:** choosing *Always hidden* adds the id and moves the widget to the split with `omarchy bar move`. *Tucked* reverses it.
- **By dragging in `all`:** a widget dropped between two hidden ones, or beyond the last, becomes hidden. A hidden widget dropped among tucked ones becomes tucked. Dropped exactly at the split, it keeps the status it had, and a newly arrived widget is tucked.
- **When the opening direction flips:** the far end changes sides, so Tuck moves the listed widgets to the new far end, in order.
- **Untuck:** also removes the id from the list.

Measuring relies on the layout of Omarchy's own items, which isn't a documented interface. If the sizes can't be read, Tuck treats every widget as tucked, so nothing becomes unreachable, and logs one warning.

With `alwaysHidden` off (the default), hidden items behave as tucked and their placement is remembered.

## App icons

Source: Quickshell's `SystemTray`. Passive items are skipped, as are those Omarchy's tray leaves out (LocalSend, and Dropbox or Superwhisper when their widget is on the bar).

- **Identity:** the item's id with digits removed, so an id that changes on each launch keeps its place. If nothing is left, its title is used the same way. Items with the same key share a place.
- **Clicks:** left activates, or opens the menu for menu-only items; right opens the menu; middle runs the secondary action; the wheel scrolls.
- **Menus:** drawn by Tuck, with submenus, check marks, icons, separators and disabled rows, as in the stock tray. An open app menu holds Tuck open.
- **Symbolic icons** take the bar's text color.
- **Placing:** in settings, each icon has Shown, Tucked and Always hidden. Omarchy's bar can't drag app icons, so Tuck says so there.
- App-supplied text is always drawn as plain text. Tooltips go through Omarchy's component, so markup characters are neutralized first.

The menu and icon code is adapted from Omarchy's `Tray.qml` (MIT), with attribution in the file and the README.

### Taking over from the stock tray

While `omarchy.tray` is on the bar, Tuck draws no app icons, so none appear twice, and shows its existing warning with a new button, **Use Tuck instead**. It:

1. copies the tray's icons: pinned becomes shown, hidden becomes always hidden, the rest stay tucked;
2. turns on `alwaysHidden` if any icon was hidden;
3. runs `omarchy plugin disable omarchy.tray`.

Settings are saved before the tray is removed. If step 3 fails, the tray stays, the warning stays, and the error is shown.

## Opening and closing

- **Auto-hide** counts from opening. When it runs out while the pointer is over Tuck, a panel or app menu is open, a widget is being dragged or settings are open, Tuck checks again every second. With `autoHideGrace` on, it waits 2 more seconds once they're gone. Today the full countdown restarts instead.
- **Tuck away on app switch** (`collapseOnAppSwitch`): in click mode, when another app takes focus, Tuck checks 0.3 seconds later and closes unless something above holds it. Moving between windows of one app doesn't count, nor does focus going to the bar. Where focus follows the mouse, leaving the bar can itself switch apps, so with `autoHideGrace` on Tuck also waits until the pointer has been away for 2 seconds.
- **Peek:** IPC `press` toggles at once. IPC `release` closes again if Tuck was collapsed at the press and the key was held longer than 0.35 seconds.
- **Stay open on external displays** (`keepOpenOnExternal`): Tuck doesn't close by itself on displays other than the built-in one (`eDP`, `LVDS`, `DSI`). This stands in for macOS's "displays without a notch".
- **Hover mode** keeps its 150 ms and 450 ms delays and its 1.1.2 rules: opened by IPC or **Start open**, it waits for the pointer to come and go before closing; closed by a click under the pointer, it waits for the pointer to leave before opening again.

One difference remains: on macOS the pointer anywhere in the menu bar holds Tuck open. Here it's the pointer over Tuck, since plugins aren't told about the rest of the bar.

The README shows the peek binding. Tuck doesn't edit Hyprland files:

```lua
o.bind_hold("SUPER + BACKSLASH", "Tuck", "omarchy-shell tim.tuck press",
  "Tuck release", "omarchy-shell tim.tuck release")
```

## Appearance

- `arrowEmoji`: one emoji or character in place of the arrow; only the last character typed is kept. Emoji keep their own colors.
- `fadeEmojiWhenOpen`: draws it at 45% while open.
- `showDivider`: the solid line beside the arrow while open. The dashed line shows in `all` whatever this is set to.
- `iconSpacing`: `default`, `compact` or `tight`, for app icons inside Tuck. Other widgets set their own width, so this is narrower than on macOS.
- `showCount` counts tucked widgets and app icons, not always-hidden ones.
- `hideWhenEmpty` hides the arrow when nothing is tucked or always hidden. Shown icons stay.

## New settings

| Setting | Values | Default |
|---|---|---|
| `alwaysHidden` | on, off | off |
| `alwaysHiddenIds` | widget ids | none |
| `appIcons` | icon key to `shown` or `hidden` | none |
| `autoHideGrace` | on, off | on |
| `collapseOnAppSwitch` | on, off | on |
| `keepOpenOnExternal` | on, off | off |
| `arrowEmoji` | one character | none |
| `fadeEmojiWhenOpen` | on, off | on |
| `showDivider` | on, off | on |
| `iconSpacing` | `default`, `compact`, `tight` | `default` |

New defaults match macOS. Existing settings keep their names, values and defaults. Invalid values fall back to the default.

After updating, people will notice three changes without touching anything: app icons appear in Tuck if they don't use the stock tray, a divider line shows while open, and Tuck closes when they switch apps. The changelog says so.

## Files

| File | Job |
|---|---|
| `Tuck.qml` | Modes, timers, IPC, the strip and arrow |
| `AppIcons.qml` (new) | One row or column of app icons |
| `AppIconMenu.qml` (new) | An app icon's menu and submenus |
| `DividerLine.qml` (new) | Solid or dashed line |
| `TuckSettings.qml` | New settings and the placement list |
| `TuckModel.js` | Settings, modes, closing decisions, the split, reveal geometry |
| `AppIconModel.js` (new) | Icon keys, filtering, places, stock tray import, safe text |

Decisions live in the two `.js` files, free of QML, so Node can test them.

## Probes first

These decide details, so they come before feature code. Each is throwaway.

1. **Measuring widgets:** can Tuck read each tucked widget's id, position and size from `sectionHost`, and do they update after a drag? If not, work stops there and the user decides; the likely fallback is an always-hidden section for app icons only.
2. **App menus:** do `SystemTray` and its menus work from a third-party plugin?

## Testing

- **Node, written first:** every mode change, each closing step, the peek threshold, the split and each drag case, direction flips, reveal geometry, icon keys, filtering, stock tray import, emoji trimming, markup-shaped names, and settings validation. CI runs both test files.
- **Live, in the running shell:** top and left bars, both directions; app menus with submenus; dragging in, out and across the split; takeover from the stock tray; peek; app switching with and without focus-follows-mouse. This machine has one display, so syncing across monitors and `keepOpenOnExternal` are tested on a temporary headless monitor (`hyprctl output create headless`), removed afterwards.
- `shell.json` is backed up before live testing and restored after.

## Done when

- Everything above works live, or is listed as untested with the reason.
- Both test files and `omarchy plugin validate .` pass.
- The README, changelog and `i18n/en.json` cover the new behavior, and the version is 1.2.0.

## Probe results

Run 2026-12-29 on Omarchy 4.5.0-3, one top bar, Tuck in `right`. Both probes pass.

**1. Measuring widgets: works.**

- **Reading slots:** walk `sectionHost`'s descendants and keep each item with both `widgetKey` and `moduleName` (`("widgetKey" in c) && ("moduleName" in c)`). `moduleName` is the entry id (`omarchy.audio`); `widgetKey` adds an instance suffix (`omarchy.audio#4`), so match on `moduleName`. `region` is `"tray"`. Position comes from `c.mapToItem(sectionHost, 0, 0)`, size from `width`/`height` (each 23×22 here).
- **Order:** positions follow `layoutConfig.tray` order. Index 0 is always at the section's start (x = 0), whatever `sectionEdge` is; only each slot's `fixedEdge` follows `sectionEdge`.
  - Tuck opening toward the end (`sectionEdge` `"start"`, arrow before the section): index 0 sits next to the arrow (near end).
  - Tuck opening toward the start (`sectionEdge` `"end"`, arrow after the section): index 0 sits at the far end.
- **Updates:** after `omarchy bar move omarchy.audio --section tray --index 0`, ids and positions updated at once (audio 0, bluetooth 23, network 46), with the section collapsed too.

**2. App icons from a plugin: works.** `import Quickshell.Services.SystemTray` loads in a third-party plugin. `SystemTray.items` listed both Tailscale items, both with id `tailscale` and the same title, status 1 (Active), `onlyMenu` true, `hasMenu` true; their icons differ (`image://qspixmap/1/1`, `…/2/1`). A `QsMenuOpener` on either item's `menu` gave 10 entries in `children.values`, including disabled rows, separators and a submenu (`Exit Nodes`, `hasChildren` true).
