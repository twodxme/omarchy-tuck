# Tuck

Tuck the bar widgets and app icons you rarely need behind a divider on the [Omarchy](https://omarchy.org) bar. Click the arrow, press a hotkey, or let it fold itself away again after a few seconds. There is a [Tuck for macOS](https://github.com/twodxme/macos-tuck) too; both are at [twodxme.com/tuck](https://twodxme.com/tuck/).

Tucked away:

![Tuck closed: a single arrow sits left of the CPU meter](docs/collapsed.png)

Open:

![Tuck open: ten tucked widgets slide out beside the arrow](docs/expanded.png)

<img src="docs/settings.png" alt="Tuck's settings popup, opened by right-clicking the arrow" width="280" align="right">

Everything is adjustable from a right-click on the arrow: click or hover to open, when it tucks itself away, arrow style or emoji, which way it opens, a count badge, where each app icon goes, and a list of tucked widgets to untuck with one click.

<br clear="right">

## Requirements

Omarchy 4.5 or newer (the Quickshell-based shell). Nothing else to install.

## Install

```bash
omarchy plugin add https://github.com/twodxme/omarchy-tuck.git --enable
```

Tuck lands on the bar as `tim.tuck`. Move it where you want the divider, for example the start of the right section:

```bash
omarchy bar move tim.tuck --section right --index 0
```

Tuck takes over from Omarchy's own tray, which is on the bar by default and shows the same section. Right-click the arrow and press **Use Tuck instead**: Tuck copies the tray's icon places (pinned icons stay shown, hidden ones go to the always-hidden section, the rest are tucked) and switches the tray off. Or switch it off yourself:

```bash
omarchy plugin disable omarchy.tray
```

App tray icons (Tailscale, Discord and the like) then show in Tuck. While the stock tray is on the bar, Tuck leaves the icons to it, so none show twice.

## Update

```bash
omarchy plugin update tim.tuck
omarchy restart shell
```

The restart matters: the shell keeps running a plugin's previous code until it restarts.

**Coming from 1.0:** right-click on the arrow now opens settings. It used to switch auto-hide off, so if Tuck stopped tucking itself away for you, that's why; turn it back on in settings.

## Remove

1. Bring tucked widgets back first: right-click the arrow and press **Untuck all**. Without Tuck nothing shows the bar's `tray` section, so anything left there disappears from the bar, and so do app icons until the stock tray is back.
2. Remove the plugin:

   ```bash
   omarchy plugin remove tim.tuck
   ```

3. If you bound a hotkey (see [Hotkey](#hotkey)), delete that line from `~/.config/hypr/bindings.lua`.

Prefer Omarchy's stock tray instead? Skip step 1 and switch it back on with `omarchy plugin enable omarchy.tray --section right --index 0`: it shows the same `tray` section.

## Use

- **Click** the arrow to show or hide what's tucked.
- **Middle-click** the arrow to show everything, the always-hidden section too. Middle-click again to go back to the tucked part. With the always-hidden section off, it acts as a click.
- **Drag** a widget along the bar and the divider opens: drop it inside to tuck it, drag one out to bring it back. Tucked widgets keep working exactly as they do on the bar, panels included.
- **Right-click** the arrow for settings, including where each app icon goes and a list of tucked widgets with **Untuck** buttons.
- **Auto-hide** folds the divider again 10 seconds after it opens. The countdown waits while the pointer is over it, while you drag, and while a panel, an app's menu or settings are open. With **Wait before tucking away** on, and something still holding it at the deadline, it waits 2 seconds more once that's gone.
- **Switching apps** folds it too in click mode, 0.3 seconds after another app takes focus. Moving between windows of one app doesn't count.

Or tuck widgets from the command line; they live in the bar's `tray` section:

```bash
omarchy bar move omarchy.bluetooth --section tray
```

### App icons

Apps' tray icons show in Tuck, each in one of three places: **Shown** beside the arrow, **Tucked** (the default) with the tucked widgets, or **Always hidden**. Omarchy's bar can't drag app icons, so you place them in settings. An app that picks a new id on each launch keeps its place.

Click an icon to open the app (or its menu, for apps that only have a menu), right-click for its menu, middle-click for its second action, and scroll on it as the app allows. Menus have submenus, check marks and icons, as in the stock tray, and keep Tuck open while they're up.

### Always-hidden section

Turn on **Always-hidden section** in settings for things you almost never need. They sit beyond a dashed line and show only with a middle-click or `omarchy-shell tim.tuck all`:

```
[hidden icons][hidden widgets] ┊ [tucked widgets][tucked icons] | ‹ [shown icons]
```

That's with the arrow at the right; opening the other way mirrors it.

Choose **Always hidden** for a widget or an icon in settings, or show everything and drag a widget past the dashed line (back in front of it to make it tucked again). Turned off, always-hidden items behave as tucked and keep their place for next time.

## Hotkey

Tuck answers over the shell's IPC, on every monitor at once:

```bash
omarchy-shell tim.tuck toggle          # or expand / collapse
omarchy-shell tim.tuck all             # show everything, like a middle-click
omarchy-shell tim.tuck press           # peek: press and release, for a hold binding
omarchy-shell tim.tuck openSettings    # on the focused monitor; or closeSettings
```

Bind it in `~/.config/hypr/bindings.lua`:

```lua
o.bind("SUPER + BACKSLASH", "Tuck", "omarchy-shell tim.tuck toggle")
```

Or hold to peek: a quick press opens or closes Tuck as `toggle` does, and holding the key opens it only until you let go.

```lua
o.bind_hold("SUPER + BACKSLASH", "Tuck", "omarchy-shell tim.tuck press",
  "Tuck release", "omarchy-shell tim.tuck release")
```

Tuck doesn't edit your Hyprland files; add the line yourself.

## Settings

Right-click the arrow, or set them from a script. Every setting is optional; a value Tuck doesn't understand falls back to its default.

| Setting | Values | Default | What it does |
|---|---|---|---|
| `openOn` | `click`, `hover` | `click` | Click the arrow, or open while the pointer is over it and close shortly after it leaves. Opened with the hotkey, it stays until the pointer has come and gone. |
| `autoHide` | `true`, `false` | `true` | Click mode: close again on its own. |
| `autoHideSeconds` | 1–300 | `10` | How long it stays open. The countdown waits while the pointer is over it, while you drag, and while a panel, an app's menu or settings are open. |
| `startOpen` | `true`, `false` | `false` | Show what's tucked when the shell starts. |
| `syncMonitors` | `true`, `false` | `true` | A click opens every monitor's bar together. The IPC toggle always does. |
| `iconStyle` | `chevron`, `arrow`, `caret`, `double`, `dots` | `chevron` | The divider's glyph. |
| `openToward` | `auto`, `start`, `end` | `auto` | Which side the widgets open on. `auto` opens away from the section's fixed edge; `start` is left (up on a vertical bar), `end` is right (down). |
| `showCount` | `true`, `false` | `false` | Number of tucked widgets and app icons beside the arrow while closed (horizontal bars). Always-hidden ones don't count. |
| `hideWhenEmpty` | `true`, `false` | `false` | No arrow while nothing is tucked or always hidden; it reappears while you drag a widget. Shown app icons stay. |
| `showTooltip` | `true`, `false` | `true` | Hover tooltip on the arrow. |
| `animate` | `true`, `false` | `true` | Slide open and closed. Omarchy's own animation switch also turns it off. |
| `alwaysHidden` | `true`, `false` | `false` | A second section that only a middle-click or the `all` command shows. Off, its items behave as tucked and keep their placement. |
| `alwaysHiddenIds` | list of widget ids | `[]` | The widgets in the always-hidden section. Set by Tuck's settings popup, or by dragging while everything is shown. |
| `appIcons` | icon key to `shown` or `hidden` | `{}` | Where each app icon sits; one not listed is tucked. Set by Tuck's settings popup. |
| `autoHideGrace` | `true`, `false` | `true` | If something still holds Tuck open when auto-hide runs out, wait 2 more seconds once it's gone before closing. On an app switch, also wait until the pointer has been off Tuck for 2 seconds, for focus that follows the mouse. |
| `collapseOnAppSwitch` | `true`, `false` | `true` | Click mode: close when another app takes focus. Moving between windows of one app, or to the bar, doesn't count. |
| `keepOpenOnExternal` | `true`, `false` | `false` | Click mode: don't close by itself on displays other than the built-in one (`eDP`, `LVDS` or `DSI`). |
| `arrowEmoji` | one emoji or character | `""` | Shown in place of the arrow; only the last character typed is kept. Emoji keep their own colors. |
| `fadeEmojiWhenOpen` | `true`, `false` | `true` | Draw the arrow emoji at 45% while open. |
| `showDivider` | `true`, `false` | `true` | A solid line beside the arrow while open. The dashed line before the always-hidden section shows either way. |
| `iconSpacing` | `default`, `compact`, `tight` | `default` | Space between app icons inside Tuck. Other widgets set their own width. |

```bash
omarchy bar set tim.tuck openOn hover
omarchy bar set tim.tuck autoHideSeconds 30
omarchy bar set tim.tuck iconStyle caret
```

### Recipes

- **Declutter, out of sight:** `hideWhenEmpty true`, `showTooltip false`, and use the hotkey.
- **Stock-tray feel:** `openOn hover`.
- **Arrow in front of the tucked widgets instead of after them:** `openToward end` on a divider in the right section (`start` does the same in the left section).
- **Keep it open while you work, tuck when presenting:** `autoHide false`, then the hotkey.

## Notes

- Tuck hosts the bar's `tray` section, the same one Omarchy's stock tray (`omarchy.tray`) opens in its drawer, and replaces it. If both are on the bar, Tuck says so in its tooltip and settings, offers **Use Tuck instead**, and leaves the app icons to the stock tray until it's gone.
- On macOS the pointer anywhere in the menu bar holds Tuck open. Here it's the pointer over Tuck, since plugins aren't told about the rest of the bar. There's no Alt-click either: Omarchy tells a widget which button was pressed, not which keys were held, so middle-click shows everything instead.
- Works on top, bottom, left and right bars. On a vertical bar the divider opens downward or upward.
- English strings ship in `i18n/en.json`; other Omarchy languages fall back to them. Translations welcome.

## Develop

```bash
for f in tests/*.test.js; do node "$f" || exit 1; done   # also checks that manifest, strings and this README agree
omarchy plugin validate .
```

Changes to `shell.json` settings apply live. Changes to the `.qml` and `.js` files need `omarchy restart shell`: the shell logs "reloading" on save but keeps the compiled component until it restarts.

## Changes

- **1.2.0:** App tray icons and their menus, in Tuck itself: if you don't use Omarchy's stock tray, they now appear in Tuck without you doing anything (tucked, until you place them in settings). A divider line shows beside the arrow while Tuck is open (**Divider line** turns it off), and Tuck now closes when you switch apps (**Tuck away on app switch**). New: an always-hidden section behind a middle-click or `omarchy-shell tim.tuck all`, hold to peek (`press` and `release`), **Use Tuck instead** to take over from the stock tray, a grace period before tucking away, staying open on external displays, an emoji in place of the arrow, and app icon spacing. The tooltip and count include app icons.
- **1.1.2:** In hover mode, opening with the hotkey or **Start open** no longer shuts again right away, and a click closes it for good instead of it reopening under the pointer. With several monitors, a click or the hotkey always brings every bar to the same state. **Tuck away automatically** can be switched back on after `autoHideSeconds 0`. Closing settings no longer risks cutting an **Untuck all** short, and switching on **Hide when empty** no longer pulls the arrow out from under the open settings. An empty section makes room to drop the first widget into.
- **1.1.1:** **Untuck works** (in 1.1.0 it silently did nothing: Omarchy lets only bar plugins rewrite the layout, so it now goes through `omarchy bar move`). `openSettings` opens on the focused monitor. A warning when Omarchy's stock tray is also on the bar. The settings popup is built only while it's open instead of living in every monitor's bar. Tests run on GitHub.
- **1.1.0:** settings popup (right-click), hover mode, auto-hide timing, arrow styles, open direction, count badge, hide when empty, per-monitor clicks, start open, untuck from settings, `openSettings`/`closeSettings` IPC.
- **1.0.0:** first release.

## License

MIT. The app icons and their menus are adapted from Omarchy's `plugins/bar/widgets/Tray.qml` (MIT, © Basecamp/Omarchy contributors).
