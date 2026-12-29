.pragma library

// Pure helpers for app tray icons, kept free of QML so tests can run them in node.

var SPACING_SCALES = { compact: 0.85, tight: 0.7 }

function withoutDigits(value) {
  return String(value || "").replace(/[0-9]/g, "").trim()
}

// Some apps pick a new id on each launch, differing only in digits.
function iconKey(item) {
  return withoutDigits(item && item.id) || withoutDigits(item && item.title)
}

// An item without a key has no saved place.
function placeOf(key, appIcons) {
  var place = key && appIcons ? appIcons[key] : undefined
  return place === "shown" || place === "hidden" ? place : "tucked"
}

// Adapted from Omarchy's plugins/bar/widgets/TrayModel.js (MIT).
function text(value) {
  return String(value || "").toLowerCase()
}

function itemNamed(item, name) {
  if (!item) return false
  return text(item.id).indexOf(name) !== -1
    || text(item.title).indexOf(name) !== -1
    || text(item.tooltipTitle).indexOf(name) !== -1
}

function entryId(entry) {
  if (typeof entry === "string") return entry
  if (entry && typeof entry === "object") {
    var id = entry.id
    if (id !== undefined && id !== null && String(id) !== "") return String(id)
  }
  return ""
}

function layoutHasWidget(layout, id) {
  var sections = ["left", "centerBegin", "center", "centerEnd", "right", "tray"]
  for (var s = 0; s < sections.length; s++) {
    var entries = layout && layout[sections[s]]
    if (!Array.isArray(entries)) continue
    for (var i = 0; i < entries.length; i++) {
      if (entryId(entries[i]) === id) return true
    }
  }
  return false
}

// A bar widget that stands in for an app's tray item takes its place.
var widgetsForTrayItems = [
  { widget: "omarchy.dropbox", item: "dropbox" },
  { widget: "superwhisper.panel", item: "superwhisper" }
]

// LocalSend's item shows no state and does nothing Share > Receive doesn't.
function ownedByOmarchy(item, layout) {
  if (itemNamed(item, "localsend")) return true
  for (var i = 0; i < widgetsForTrayItems.length; i++) {
    var owner = widgetsForTrayItems[i]
    if (itemNamed(item, owner.item) && layoutHasWidget(layout, owner.widget)) return true
  }
  return false
}

function visibleItems(items, layout, statusPassive) {
  var visible = []
  for (var i = 0; items && i < items.length; i++) {
    var item = items[i]
    if (item && item.status !== statusPassive && !ownedByOmarchy(item, layout)) visible.push(item)
  }
  return visible
}

// With the always-hidden section off, hidden icons behave as tucked.
function placeNow(key, appIcons, alwaysHidden) {
  var place = placeOf(key, appIcons)
  return place === "hidden" && !alwaysHidden ? "tucked" : place
}

function byPlace(items, appIcons, alwaysHidden) {
  var places = { shown: [], tucked: [], hidden: [] }
  for (var i = 0; items && i < items.length; i++)
    places[placeNow(iconKey(items[i]), appIcons, alwaysHidden)].push(items[i])
  return places
}

// A name for an icon in settings, from its id: titles are often status text
// that changes. Digits go, underscores become spaces, the first letter is
// capitalized; the title only when the id gives nothing.
function iconLabel(item) {
  var name = plainText(withoutDigits(item && item.id).replace(/_/g, " "))
  if (!name) return plainText(item && item.title)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// The settings popup's placement rows, { key, id, label, place }: one per key, in
// the items' order. Items sharing a key share a row; one without a key has
// no saved place, so no row.
function placementRows(items, appIcons, alwaysHidden) {
  var rows = []
  var seen = {}
  for (var i = 0; items && i < items.length; i++) {
    var key = iconKey(items[i])
    if (!key || seen[key]) continue
    seen[key] = true
    rows.push({ key: key, id: plainText(items[i].id), label: iconLabel(items[i]), place: placeNow(key, appIcons, alwaysHidden) })
  }
  return rows
}

// A copy of `appIcons` with `key` moved. Tucked is the default, so isn't stored.
function withPlace(appIcons, key, place) {
  if (!key) return appIcons
  var places = {}
  for (var other in appIcons) places[other] = appIcons[other]
  if (place === "tucked") delete places[key]
  else places[key] = place
  return places
}

// What a click on a place chip changes: `chosen`, or null when it is the
// place already showing. Omarchy's ButtonGroup reports a click on the
// selected chip too, and storing what shows could erase a saved place (an
// always-hidden icon shows as tucked while that section is off).
function placeChange(current, chosen) {
  return chosen === current ? null : chosen
}

// Omarchy's tray entry as Tuck settings: pinned icons become shown, hidden
// ones always hidden (hidden wins), the rest stay tucked.
function importStockTray(trayEntry) {
  var appIcons = {}
  var alwaysHidden = false
  var lists = [["pinned", "shown"], ["hidden", "hidden"]]
  for (var l = 0; l < lists.length; l++) {
    var ids = trayEntry && trayEntry[lists[l][0]]
    if (!Array.isArray(ids)) continue
    for (var i = 0; i < ids.length; i++) {
      var key = typeof ids[i] === "string" ? iconKey({ id: ids[i] }) : ""
      if (!key) continue
      appIcons[key] = lists[l][1]
      if (lists[l][1] === "hidden") alwaysHidden = true
    }
  }
  return { appIcons: appIcons, alwaysHidden: alwaysHidden }
}

// App-supplied text on one line, without control characters. Not escaped: it is
// only ever drawn as plain text.
function plainText(value, max) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, max === undefined ? 200 : max)
}

// Length an app icon takes along the bar, never crowding the icon itself.
function iconExtent(spacing, slot, iconSize) {
  var scale = SPACING_SCALES[spacing]
  return scale ? Math.max(iconSize + 2, Math.round(slot * scale)) : slot
}

// What a click on an app icon does, as in Omarchy's tray: "activate", "menu",
// "secondary", or "" for other buttons.
function clickAction(button, onlyMenu) {
  if (button === "left") return onlyMenu ? "menu" : "activate"
  if (button === "right") return "menu"
  if (button === "middle") return "secondary"
  return ""
}

// Whether `item` is still among `items`: an app that quits leaves the list.
function listed(items, item) {
  if (!item || !items) return false
  for (var i = 0; i < items.length; i++) if (items[i] === item) return true
  return false
}

// Whether an icon in `place` is on screen in `mode`; `holdOpen` (a drag or a
// tucked widget's panel) shows the tucked part of a collapsed Tuck.
function placeShows(place, mode, holdOpen) {
  if (place === "shown") return true
  if (place === "hidden") return mode === "all"
  return mode !== "collapsed" || !!holdOpen
}

// Adapted from Omarchy's plugins/bar/widgets/Tray.qml (MIT): rows of the root
// menu that only repeat the item, a first submenu named after it and
// separators at the top. Inside a submenu every row is real.
function menuRowHidden(atRoot, index, entry, itemTitle) {
  if (!atRoot || !entry) return false
  var rootTitle = index === 0 && !!entry.hasChildren
    && String(entry.text || "").toLowerCase() === String(itemTitle || "").toLowerCase()
  return rootTitle || (!!entry.isSeparator && index <= 1)
}

if (typeof module !== "undefined") {
  module.exports = {
    iconKey: iconKey, placeOf: placeOf, ownedByOmarchy: ownedByOmarchy, visibleItems: visibleItems,
    byPlace: byPlace, placementRows: placementRows, iconLabel: iconLabel, withPlace: withPlace, placeChange: placeChange, importStockTray: importStockTray, plainText: plainText, iconExtent: iconExtent,
    clickAction: clickAction, listed: listed, placeShows: placeShows, menuRowHidden: menuRowHidden
  }
}
