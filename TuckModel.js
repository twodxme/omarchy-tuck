.pragma library

// Pure helpers for Tuck.qml, kept free of QML so tests can run them in node.

var MODES = ["collapsed", "open", "all"]
var PEEK_MS = 350
var GRACE_MS = 2000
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

// ------------------------------------------------------------- appearance

// What the arrow draws: the chosen emoji, else the style's glyph.
function arrowText(cfg, towardEnd, open) {
  return cfg.arrowEmoji || glyph(cfg.iconStyle, towardEnd, open)
}

// An emoji keeps its colours, so open shows by fading it instead.
function arrowOpacity(cfg, open) {
  return cfg.arrowEmoji && open && cfg.fadeEmojiWhenOpen ? 0.45 : 1
}

// The number beside the arrow. Always-hidden things don't count.
function countShown(tuckedWidgets, tuckedIcons) {
  return tuckedWidgets + tuckedIcons
}

function hasHiddenContent(tuckedCount, hiddenCount) {
  return tuckedCount + hiddenCount > 0
}

// With "hide when empty". A drag counts as `open`.
function arrowHidden(cfg, hasContent, open, settingsOpen) {
  return cfg.hideWhenEmpty && !hasContent && !open && !settingsOpen
}

// Which lines show: the solid one beside the arrow while open, the dashed one
// at the split in "all". With nothing tucked (`tuckedLength` 0) both would
// land beside the arrow, and the dashed one is the one that says something.
function dividers(cfg, mode, open, tuckedLength, hiddenCount) {
  var dashed = mode === "all" && cfg.alwaysHidden && hiddenCount > 0
  return { solid: open && cfg.showDivider && !(dashed && tuckedLength <= 0), dashed: dashed }
}

// Where the 1 px dashed line sits in the strip: just past the tucked part,
// counted from the near end, and always inside the strip, which is clipped.
function splitLinePosition(towardEnd, stripLength, tuckedLength) {
  var at = Math.round(towardEnd ? tuckedLength : stripLength - tuckedLength - 1)
  return Math.max(0, Math.min(at, stripLength - 1))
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
// The shown app icons (`shownLength`) sit on the arrow's other side, outside
// the clip, so they show in every mode.
function revealGeometry(towardEnd, chevronLength, revealLength, stripLength, shownLength) {
  var shown = shownLength || 0
  if (towardEnd) return { shownAt: 0, chevronAt: shown, clipAt: shown + chevronLength, stripAt: 0 }
  return { shownAt: revealLength + chevronLength, chevronAt: revealLength, clipAt: 0, stripAt: revealLength - stripLength }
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

// ---------------------------------------------------------------- closing

// Whether auto-hide closes now. It counts from opening; with `grace`, if
// something still held at the deadline, it waits 2 s after that is gone.
function autoHideDue(state) {
  var deadline = state.openedAt + state.seconds * 1000
  if (state.held || state.now < deadline) return false
  if (state.grace && state.lastHeldAt !== null && state.lastHeldAt >= deadline)
    return state.now - state.lastHeldAt >= GRACE_MS
  return true
}

// Whether another app taking focus closes (click mode). An empty app is the
// bar or nothing. With `grace` the pointer must have been away for 2 s, since
// with focus following the mouse, leaving the bar can itself switch apps.
function appSwitchCloses(state) {
  if (state.openOn !== "click" || !state.enabled || state.held) return false
  if (!state.app || state.app === state.previousApp) return false
  return !state.grace || state.pointerAwayMs >= GRACE_MS
}

// A laptop's own panel.
function isBuiltInScreen(name) {
  return /^(eDP|LVDS|DSI)/.test(String(name || ""))
}

// Whether the bar on this screen may close Tuck without being asked.
function closesByItself(keepOpenOnExternal, screenName) {
  return !keepOpenOnExternal || isBuiltInScreen(screenName)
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

// Omarchy's own tray entry when it is on the bar too, else null.
function stockTrayEntry(layout) {
  if (!layout) return null
  for (var key in layout) {
    if (key === "tray" || !Array.isArray(layout[key])) continue
    for (var i = 0; i < layout[key].length; i++)
      if (entryId(layout[key][i]) === "omarchy.tray") return layout[key][i]
  }
  return null
}

// It hosts the same section as Tuck, so the two fight over it.
function hasStockTray(layout) {
  return stockTrayEntry(layout) !== null
}

// The command that untucks `ids`: Omarchy lets only bar plugins rewrite the
// layout, so widgets move through `omarchy bar move`. They land on the
// visible side of the divider (before it when the section opens past it)
// in their tucked order. Ids travel as arguments, never inside the script.
// The always-hidden list loses the ids as each one leaves the section
// (reconcileHidden), not here.
function untuckCommand(ids, tuckId, towardEnd) {
  var list = (Array.isArray(ids) ? ids : []).filter(function(id) { return typeof id === "string" && id !== "" })
  if (!list.length) return null
  // Each --after lands right after the divider, so go last to first.
  if (!towardEnd) list = list.slice().reverse()
  var script = 'for id; do omarchy bar move "$id" ' + (towardEnd ? "--before" : "--after") + ' "$TUCK_ID" || exit 1; done'
  return ["sh", "-c", 'TUCK_ID=$1; shift; ' + script, "sh", tuckId].concat(list)
}

// ------------------------------------------------------ always-hidden split
//
// Orders here run near to far: from the arrow outward. The tray section's
// array starts at the bar's start, so it is near to far when Tuck opens
// toward the end (nearIsIndexZero) and the other way round otherwise.

// Where each part of the strip starts, laid out from the bar's start: near to
// far it is [tucked icons][section][hidden icons], mirrored when Tuck opens
// toward the start.
function stripOffsets(towardEnd, tuckedIconsLen, sectionLen, hiddenIconsLen) {
  if (towardEnd) return { tuckedIconsAt: 0, sectionAt: tuckedIconsLen, hiddenIconsAt: tuckedIconsLen + sectionLen }
  return { tuckedIconsAt: hiddenIconsLen + sectionLen, sectionAt: hiddenIconsLen, hiddenIconsAt: 0 }
}

// Slots measured in the section, [{ id, start }], to [{ id, length }] in the
// layout's `order` (the bar's order; a zero-width widget ties with its
// neighbour, so positions alone can't order it). Each runs from its start to
// the next one's (the first from 0, the last to the section's end), so
// spacing between widgets is counted and the lengths add up to the
// section's. Null when the measurement doesn't fit the layout: an id missing
// or extra, or positions out of order.
function measuredSlots(items, extent, order) {
  var pool = (Array.isArray(items) ? items : []).slice()
  var ids = Array.isArray(order) ? order : []
  if (pool.length !== ids.length) return null
  var starts = []
  for (var i = 0; i < ids.length; i++) {
    var at = -1
    for (var k = 0; k < pool.length && at === -1; k++) if (pool[k] && pool[k].id === ids[i]) at = k
    if (at === -1) return null
    var start = Number(pool[at].start)
    pool[at] = null
    if (!isFinite(start) || (i > 0 && start < starts[i - 1] - 0.5)) return null
    starts.push(start)
  }
  return ids.map(function(id, i) {
    var from = i === 0 ? 0 : starts[i]
    var to = i + 1 < ids.length ? starts[i + 1] : Number(extent)
    return { id: id, length: Math.max(0, to - from) }
  })
}

// The unbroken run of listed ids at one end of `order` (the far end, or the
// near end with fromNear), in near-to-far order.
function hiddenRun(order, hiddenIds, fromNear) {
  var listed = idList(hiddenIds)
  var ids = Array.isArray(order) ? order : []
  var run = []
  if (fromNear) {
    for (var i = 0; i < ids.length && listed.indexOf(ids[i]) !== -1; i++) run.push(ids[i])
  } else {
    for (var j = ids.length - 1; j >= 0 && listed.indexOf(ids[j]) !== -1; j--) run.unshift(ids[j])
  }
  return run
}

// The tray section split into tucked and always-hidden widgets. `slots` are
// [{ id, length }] near to far. The hidden part is the unbroken run of listed
// ids from the far end; a listed widget outside it, or an id not in the
// section, changes nothing. With `enabled` off, everything is tucked.
function splitSection(slots, hiddenIds, enabled) {
  var list = Array.isArray(slots) ? slots : []
  var order = list.map(function(slot) { return slot.id })
  var run = enabled ? hiddenRun(order, hiddenIds, false) : []
  var out = { tucked: [], hidden: [], tuckedLength: 0, hiddenLength: 0 }
  var split = list.length - run.length
  for (var i = 0; i < list.length; i++) {
    var length = Number(list[i].length) || 0
    if (i < split) { out.tucked.push(list[i].id); out.tuckedLength += length }
    else { out.hidden.push(list[i].id); out.hiddenLength += length }
  }
  return out
}

function sameList(a, b) {
  if (a.length !== b.length) return false
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function without(list, id) {
  return list.filter(function(x) { return x !== id })
}

// Whether moving `id` alone turns `before` into `after`.
function explains(before, after, id) {
  if (after.indexOf(id) === -1) return false
  return sameList(without(before, id), without(after, id))
}

// The one id whose move explains going from oldOrder to newOrder: a widget
// dragged within the section, or one newly arrived in it. Null for anything
// else (no change, a removal, several moves). An adjacent swap fits either
// widget: `hint`, the widget the bar said was being dragged, settles it if it
// fits; without one, take the one that came nearer, which never hides a widget.
function movedId(oldOrder, newOrder, hint) {
  var before = Array.isArray(oldOrder) ? oldOrder : []
  var after = Array.isArray(newOrder) ? newOrder : []
  if (typeof hint === "string" && hint !== "" && !sameList(before, after) && explains(before, after, hint)
    && after.length - before.length === (before.indexOf(hint) === -1 ? 1 : 0)) return hint
  if (after.length === before.length + 1) {
    for (var i = 0; i < after.length; i++) {
      if (before.indexOf(after[i]) === -1) return sameList(without(after, after[i]), before) ? after[i] : null
    }
    return null
  }
  if (after.length !== before.length || sameList(before, after)) return null
  for (var j = 0; j < after.length; j++) {
    if (before.indexOf(after[j]) === -1) return null
    if (sameList(without(before, after[j]), without(after, after[j]))) return after[j]
  }
  return null
}

// `ids` without duplicates or any not in `order`, as listed.
function keepPresent(ids, order) {
  var present = Array.isArray(order) ? order : []
  return idList(ids).filter(function(id) { return present.indexOf(id) !== -1 })
}

// The always-hidden list after the section went from oldOrder to newOrder,
// with `hint` as movedId takes it. Status always comes from the run that
// shows before the change (a listed widget outside it is tucked), and the
// list returned is the run that shows after it, near to far, so a listed but
// tucked id never turns hidden later. For one drag: dropped between two
// hidden widgets or beyond the last, the widget is hidden; dropped among
// tucked ones, tucked; dropped at the split, it keeps its status, and a
// newcomer is tucked. A widget leaving the section changes no one else's
// status. `intents` ({ id: "hidden" | "tucked" }) are moves Tuck
// made itself (setWidgetPlace, a flip): at the split, or when several moves
// arrive as one change, they get the status Tuck meant. Anything else (a
// hand edit) hides nothing new. Ids gone from the section are dropped.
// With `enabled` false (the always-hidden section off, so everything shows
// as tucked) a drag decides nothing: the list keeps its ids, as listed,
// less those gone from the section.
function reconcileHidden(oldOrder, newOrder, hiddenIds, hint, intents, enabled) {
  var after = Array.isArray(newOrder) ? newOrder : []
  if (enabled === false) return keepPresent(hiddenIds, after)
  var before = Array.isArray(oldOrder) ? oldOrder : []
  var meant = intents && typeof intents === "object" ? intents : {}
  // Tuck writes the list before it moves, so its own ids count as listed
  // for what showed before the move.
  var listedBefore = idList(hiddenIds)
  for (var k in meant) if (listedBefore.indexOf(k) === -1) listedBefore.push(k)
  // Read on the old order, then without the widgets that left (untucked,
  // dragged out): a hidden one leaving doesn't break the run for the ones
  // nearer than it, and a tucked one leaving doesn't join a listed but
  // tucked widget to it.
  var hiddenBefore = hiddenRun(before, listedBefore, false).filter(function(x) { return after.indexOf(x) !== -1 })
  var candidates = hiddenBefore.slice()
  function set(id, hidden) {
    candidates = without(candidates, id)
    if (hidden) candidates.push(id)
  }
  for (var key in meant) if (meant[key] === "hidden" || meant[key] === "tucked") set(key, meant[key] === "hidden")
  var id = movedId(before, after, hint)
  if (id !== null) {
    var at = after.indexOf(id)
    var nearer = at > 0 ? after[at - 1] : null
    var farther = at + 1 < after.length ? after[at + 1] : null
    var hidden
    if (nearer !== null && hiddenBefore.indexOf(nearer) !== -1) hidden = true          // between two hidden ones, or beyond the last
    else if (farther !== null && hiddenBefore.indexOf(farther) === -1) hidden = false  // among tucked ones
    else if (meant[id] === "hidden" || meant[id] === "tucked") hidden = meant[id] === "hidden"  // at the split, as Tuck meant
    else hidden = hiddenBefore.indexOf(id) !== -1                                      // at the split: as it was
    set(id, hidden)
  }
  return hiddenRun(after, candidates, false)
}

function moveArgv(id, index) {
  return ["omarchy", "bar", "move", id, "--section", "tray", "--index", String(index)]
}

// Where a widget at near-to-far position `at` of `count` sits in the bar's array.
function barIndex(at, count, nearIsIndexZero) {
  return nearIsIndexZero ? at : count - 1 - at
}

// Where widget `id` goes to become always hidden (toHidden) or tucked: the
// split between the two parts, as the run that shows now (a listed but
// tucked id doesn't count) has it. Returns { order, list }: the near-to-far
// order after the move and the always-hidden list to store, near to far.
function placement(id, toHidden, order, hiddenIds) {
  var ids = Array.isArray(order) ? order : []
  var run = without(hiddenRun(ids, hiddenIds, false), id)
  if (ids.indexOf(id) === -1) return { order: ids.slice(), list: run }
  var rest = without(ids, id)
  var at = rest.length - run.length
  var target = rest.slice(0, at).concat([id], rest.slice(at))
  return { order: target, list: toHidden ? [id].concat(run) : run }
}

// The always-hidden list to store when placing `id` (see placement).
function placeList(id, toHidden, order, hiddenIds) {
  return placement(id, toHidden, order, hiddenIds).list
}

// The `omarchy bar move` argv lists that make widget `id` always hidden
// (toHidden) or tucked: none if it already shows that way with the list
// placeList stores, else one move to the split. `order` is near to far;
// `hiddenIds` may already have the change or not. --index is where the
// widget ends up in the section's array.
function placeCommands(id, toHidden, order, hiddenIds, nearIsIndexZero) {
  var ids = Array.isArray(order) ? order : []
  if (ids.indexOf(id) === -1) return []
  var place = placement(id, toHidden, ids, hiddenIds)
  var now = hiddenRun(ids, place.list, false)
  var settled = now.length === place.list.length && place.list.every(function(x) { return now.indexOf(x) !== -1 })
  if (settled) return []
  return [moveArgv(id, barIndex(place.order.indexOf(id), ids.length, nearIsIndexZero))]
}

// After the opening direction flips, the always-hidden widgets sit at what is
// now the near end. These argv lists move that run to the new far end,
// keeping the widgets in their order along the bar. `order` is near to far
// for the new direction.
function flipCommands(order, hiddenIds, nearIsIndexZero) {
  var ids = Array.isArray(order) ? order : []
  var run = hiddenRun(ids, hiddenIds, true)
  if (!run.length || run.length === ids.length) return []
  var barOrder = nearIsIndexZero ? ids.slice() : ids.slice().reverse()
  var moving = barOrder.filter(function(id) { return run.indexOf(id) !== -1 })
  return moving.map(function(id, k) {
    return moveArgv(id, nearIsIndexZero ? barOrder.length - 1 : k)
  })
}

// `count` is what a click shows (tucked widgets and app icons); `hasContent`
// also counts the always-hidden ones. With `conflict` (Omarchy's tray holds
// the section, so Tuck shows none of it) there is no count line: the
// conflict warning leads instead.
function tooltip(strings, count, hasContent, open, cfg, secsText, conflict) {
  var first
  if (conflict) first = ""
  else if (!hasContent) first = strings.t("tooltip.empty")
  else if (open) first = strings.t("tooltip.hide")
  else if (count === 0) first = strings.t("tooltip.onlyHidden")
  else first = strings.tn("tooltip.show", count).arg(String(count))
  var second
  if (cfg.openOn === "hover") second = strings.t("tooltip.hoverMode")
  else if (cfg.autoHide) second = strings.tn("tooltip.autoHideOn", cfg.autoHideSeconds).arg(secsText)
  else second = strings.t("tooltip.autoHideOff")
  return (first ? first + "\n" : "") + second + "\n" + strings.t("tooltip.settings")
}

if (typeof module !== "undefined") {
  module.exports = {
    MODES: MODES, ICON_STYLES: ICON_STYLES, OPEN_ON: OPEN_ON, OPEN_TOWARD: OPEN_TOWARD,
    ICON_SPACINGS: ICON_SPACINGS, lastCharacter: lastCharacter,
    resolve: resolve, withSetting: withSetting,
    arrowText: arrowText, arrowOpacity: arrowOpacity, countShown: countShown,
    hasHiddenContent: hasHiddenContent, arrowHidden: arrowHidden, dividers: dividers, splitLinePosition: splitLinePosition,
    opensTowardEnd: opensTowardEnd, glyph: glyph, revealTarget: revealTarget, revealGeometry: revealGeometry,
    shownSpan: shownSpan, emptyDropRoom: emptyDropRoom,
    nextMethod: nextMethod, autoHideDue: autoHideDue, appSwitchCloses: appSwitchCloses,
    isBuiltInScreen: isBuiltInScreen, closesByItself: closesByItself, peekReleaseCloses: peekReleaseCloses, tuckedIds: tuckedIds, stockTrayEntry: stockTrayEntry, hasStockTray: hasStockTray,
    untuckCommand: untuckCommand, prettyName: prettyName, tooltip: tooltip,
    stripOffsets: stripOffsets, measuredSlots: measuredSlots, hiddenRun: hiddenRun, splitSection: splitSection,
    sameList: sameList, movedId: movedId, keepPresent: keepPresent, reconcileHidden: reconcileHidden,
    placeCommands: placeCommands, placeList: placeList, flipCommands: flipCommands
  }
}
