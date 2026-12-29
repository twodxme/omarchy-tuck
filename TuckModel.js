.pragma library

// Pure helpers for Tuck.qml, kept free of QML so tests can run them in node.

var MODES = ["collapsed", "open", "all"]
var PEEK_MS = 350
var ICON_STYLES = ["chevron", "arrow", "caret", "double", "dots"]
var OPEN_ON = ["click", "hover"]
var OPEN_TOWARD = ["auto", "start", "end"]
var ICON_SPACINGS = ["default", "compact", "tight"]

// Nerd Font glyphs per style: [points toward bar start, points toward bar end].
// Vertical bars rotate the glyph 90 degrees, so start/end read as up/down.
var GLYPHS = {
  chevron: ["", ""],
  arrow: ["", ""],
  caret: ["", ""],
  double: ["", ""],
  dots: ["", ""]
}

function oneOf(value, allowed, fallback) {
  return allowed.indexOf(value) !== -1 ? value : fallback
}

// `omarchy bar set` stores strings unless given --json, so accept both.
function flag(value, fallback) {
  if (value === true || value === "true") return true
  if (value === false || value === "false") return false
  return fallback
}

function wholeNumber(value, min, max, fallback) {
  var n = Number(value)
  if (value === null || value === undefined || value === "" || !isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.round(n)))
}

// Widget ids from shell.json: non-empty strings, each once.
function idList(value) {
  var ids = []
  if (!Array.isArray(value)) return ids
  for (var i = 0; i < value.length; i++) {
    var id = value[i]
    if (typeof id === "string" && id !== "" && ids.indexOf(id) === -1) ids.push(id)
  }
  return ids
}

// App icon key -> "shown" or "hidden". Tucked is the default, so isn't stored.
function iconPlaces(value) {
  var places = {}
  if (!value || typeof value !== "object" || Array.isArray(value)) return places
  for (var key in value) {
    if (value[key] === "shown" || value[key] === "hidden") places[key] = value[key]
  }
  return places
}

// Code points that belong to the character before them: the zero-width joiner,
// text and emoji presentation, keycap, skin tones, flag tags and combining accents.
function extendsCluster(code) {
  return code === 0x200D || code === 0xFE0E || code === 0xFE0F || code === 0x20E3
    || (code >= 0xE0020 && code <= 0xE007F)
    || (code >= 0x1F3FB && code <= 0x1F3FF) || (code >= 0x0300 && code <= 0x036F)
}

// Flags are pairs of these.
function regionalIndicator(code) {
  return code >= 0x1F1E6 && code <= 0x1F1FF
}

// The last character typed, as a person sees it: an emoji built from several
// code points stays whole. QML's JS has no Intl.Segmenter.
function lastCharacter(text) {
  var s = String(text || "")
  var points = []
  for (var i = 0; i < s.length; ) {
    var code = s.codePointAt(i)
    points.push(code)
    i += code > 0xFFFF ? 2 : 1
  }
  if (!points.length) return ""
  var from = points.length - 1
  if (regionalIndicator(points[from])) {
    // Flags pair up from the start of a run, so an odd one out stands alone.
    var run = 1
    while (run <= from && regionalIndicator(points[from - run])) run++
    if (run % 2 === 0) from--
  } else {
    while (from > 0 && (extendsCluster(points[from]) || points[from - 1] === 0x200D)) from--
  }
  return String.fromCodePoint.apply(String, points.slice(from))
}

// Every setting, validated, with its default. Anything a user could type in
// shell.json lands on a sane value rather than breaking the widget.
function resolve(settings) {
  var s = settings && typeof settings === "object" ? settings : {}
  // Before settings existed, autoHideSeconds 0 meant "never auto-hide".
  var legacyNever = Number(s.autoHideSeconds) === 0 && s.autoHideSeconds !== "" && s.autoHideSeconds !== null && s.autoHideSeconds !== undefined
  return {
    openOn: oneOf(s.openOn, OPEN_ON, "click"),
    autoHide: legacyNever ? false : flag(s.autoHide, true),
    autoHideSeconds: wholeNumber(s.autoHideSeconds, 1, 300, 10),
    startOpen: flag(s.startOpen, false),
    syncMonitors: flag(s.syncMonitors, true),
    iconStyle: oneOf(s.iconStyle, ICON_STYLES, "chevron"),
    openToward: oneOf(s.openToward, OPEN_TOWARD, "auto"),
    showCount: flag(s.showCount, false),
    hideWhenEmpty: flag(s.hideWhenEmpty, false),
    showTooltip: flag(s.showTooltip, true),
    animate: flag(s.animate, true),
    alwaysHidden: flag(s.alwaysHidden, false),
    alwaysHiddenIds: idList(s.alwaysHiddenIds),
    appIcons: iconPlaces(s.appIcons),
    autoHideGrace: flag(s.autoHideGrace, true),
    collapseOnAppSwitch: flag(s.collapseOnAppSwitch, true),
    keepOpenOnExternal: flag(s.keepOpenOnExternal, false),
    arrowEmoji: typeof s.arrowEmoji === "string" ? lastCharacter(s.arrowEmoji.trim()) : "",
    fadeEmojiWhenOpen: flag(s.fadeEmojiWhenOpen, true),
    showDivider: flag(s.showDivider, true),
    iconSpacing: oneOf(s.iconSpacing, ICON_SPACINGS, "default")
  }
}

// Whether the tucked widgets open past the divider (toward the bar's end:
// right, or down on a vertical bar). Auto opens away from the slot's fixed
// edge, so the divider stays put and the bar grows on the free side.
function opensTowardEnd(openToward, fixedEdge) {
  if (openToward === "end") return true
  if (openToward === "start") return false
  return fixedEdge === "start"
}

// Collapsed, the glyph points to where the widgets will open; open, back
// toward the divider.
function glyph(style, towardEnd, open) {
  var pair = GLYPHS[style] || GLYPHS.chevron
  var pointsEnd = open ? !towardEnd : towardEnd
  return pointsEnd ? pair[1] : pair[0]
}

// How far the strip shows past the arrow, along the bar: nothing collapsed,
// the tucked part open, all of it in "all". A drag or a tucked widget's panel
// (holdOpen) lifts a collapsed Tuck to the tucked part, never further.
function revealTarget(mode, holdOpen, tuckedLength, fullLength) {
  if (mode === "all") return fullLength
  if (mode === "open" || holdOpen) return tuckedLength
  return 0
}

// Where the arrow and the clip sit along the bar in the widget, and where the
// strip sits inside the clip, for `revealLength` of a strip `stripLength`
// long. The strip's near end stays beside the arrow, so the clip shows it
// from the arrow outward. Opening past the arrow, the arrow stays at the
// start; opening before it, the arrow rides the clip's end.
function revealGeometry(towardEnd, chevronLength, revealLength, stripLength) {
  if (towardEnd) return { chevronAt: 0, clipAt: chevronLength, stripAt: 0 }
  return { chevronAt: revealLength, clipAt: 0, stripAt: revealLength - stripLength }
}

// The stretch of the section, `start` and `length` along the bar, that the
// clip (`clipStart`, `clipLength`) shows: { start, length }, or null while
// none of it shows. Same rule as the stock tray's shownSpan.
function shownSpan(clipStart, clipLength, start, length) {
  var from = Math.max(start, clipStart)
  var to = Math.min(start + length, clipStart + clipLength)
  if (to < from) {
    if (from - to > 1) return null
    from = to
  }
  return { start: from, length: to - from }
}

// The room an empty section takes along and across the bar while a widget is
// dragged: one widget's worth, so there is a visible place to drop the first
// one. With nothing tucked the section is otherwise zero-sized, which leaves
// the bar a one-pixel line to outline and aim at.
function emptyDropRoom(count, dragging, barSize) {
  var size = Number(barSize)
  if (!dragging || count > 0 || !isFinite(size) || size <= 0) return 0
  return size
}

// A copy of the widget's inline settings with one key changed, keeping the
// rest: updateEntryInline replaces the whole entry. Switching auto-hide on
// also drops an old `autoHideSeconds: 0`, which would keep it off (see resolve).
function withSetting(settings, id, key, value) {
  var next = { id: id }
  if (settings && typeof settings === "object") {
    for (var k in settings) if (k !== "id") next[k] = settings[k]
  }
  next[key] = value
  if (key === "autoHide" && value === true && Number(next.autoHideSeconds) === 0) delete next.autoHideSeconds
  return next
}

// The method that does `action` ("toggle" or "all") on every bar at once,
// given their modes. Deciding once keeps bars that had drifted apart, as when
// one auto-hides while the pointer holds another open, from swapping states.
// Toggle closes them if any is open, else opens them. "all" steps back to open
// if any shows everything, else shows everything; with the always-hidden
// section off it is a toggle. "expand" here means: go to open.
function nextMethod(modes, action, alwaysHidden) {
  if (action === "all" && alwaysHidden) return modes.indexOf("all") !== -1 ? "expand" : "expandAll"
  return modes.indexOf("open") !== -1 || modes.indexOf("all") !== -1 ? "collapse" : "expand"
}

// Peek: letting go of the key closes again only if it opened Tuck and was held.
function peekReleaseCloses(collapsedAtPress, heldMs) {
  return collapsedAtPress && heldMs > PEEK_MS
}

function entryId(entry) {
  if (typeof entry === "string") return entry
  return entry && entry.id !== undefined && entry.id !== null ? String(entry.id) : ""
}

// "omarchy.keyboard-layout" -> "Keyboard layout", "com.omastorm.radar" -> "Radar".
// Plugins can't read the registry's display names, so derive one from the id.
function prettyName(id) {
  var s = String(id || "")
  var last = s.slice(s.lastIndexOf(".") + 1).replace(/[-_]+/g, " ").trim()
  if (!last) return s
  return last.charAt(0).toUpperCase() + last.slice(1)
}

// The ids in the tray section, in order.
function tuckedIds(layout) {
  var tray = layout && Array.isArray(layout.tray) ? layout.tray : []
  var ids = []
  for (var i = 0; i < tray.length; i++) {
    var id = entryId(tray[i])
    if (id) ids.push(id)
  }
  return ids
}

// Whether Omarchy's own tray is on the bar too. It hosts the same section, so
// the two fight over it.
function hasStockTray(layout) {
  if (!layout) return false
  for (var key in layout) {
    if (key === "tray" || !Array.isArray(layout[key])) continue
    for (var i = 0; i < layout[key].length; i++) if (entryId(layout[key][i]) === "omarchy.tray") return true
  }
  return false
}

// The command that untucks `ids`: Omarchy lets only bar plugins rewrite the
// layout, so widgets move through `omarchy bar move`. They land on the
// visible side of the divider (before it when the section opens past it)
// in their tucked order. Ids travel as arguments, never inside the script.
function untuckCommand(ids, tuckId, towardEnd) {
  var list = (Array.isArray(ids) ? ids : []).filter(function(id) { return typeof id === "string" && id !== "" })
  if (!list.length) return null
  // Each --after lands right after the divider, so go last to first.
  if (!towardEnd) list = list.slice().reverse()
  var script = 'for id; do omarchy bar move "$id" ' + (towardEnd ? "--before" : "--after") + ' "$TUCK_ID" || exit 1; done'
  return ["sh", "-c", 'TUCK_ID=$1; shift; ' + script, "sh", tuckId].concat(list)
}

function tooltip(strings, count, open, cfg, secsText) {
  var first = count === 0
    ? strings.t("tooltip.empty")
    : (open ? strings.t("tooltip.hide") : strings.tn("tooltip.show", count).arg(String(count)))
  var second
  if (cfg.openOn === "hover") second = strings.t("tooltip.hoverMode")
  else if (cfg.autoHide) second = strings.tn("tooltip.autoHideOn", cfg.autoHideSeconds).arg(secsText)
  else second = strings.t("tooltip.autoHideOff")
  return first + "\n" + second + "\n" + strings.t("tooltip.settings")
}

if (typeof module !== "undefined") {
  module.exports = {
    MODES: MODES, ICON_STYLES: ICON_STYLES, OPEN_ON: OPEN_ON, OPEN_TOWARD: OPEN_TOWARD,
    ICON_SPACINGS: ICON_SPACINGS, lastCharacter: lastCharacter,
    resolve: resolve, withSetting: withSetting,
    opensTowardEnd: opensTowardEnd, glyph: glyph, revealTarget: revealTarget, revealGeometry: revealGeometry,
    shownSpan: shownSpan, emptyDropRoom: emptyDropRoom,
    nextMethod: nextMethod, peekReleaseCloses: peekReleaseCloses, tuckedIds: tuckedIds, hasStockTray: hasStockTray,
    untuckCommand: untuckCommand, prettyName: prettyName, tooltip: tooltip
  }
}
