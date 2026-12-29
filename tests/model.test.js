const assert = require("assert")
const m = require("./load")("TuckModel.js")

// resolve: defaults
const d = m.resolve(undefined)
assert.deepStrictEqual(d, {
  openOn: "click", autoHide: true, autoHideSeconds: 10, startOpen: false, syncMonitors: true,
  iconStyle: "chevron", openToward: "auto", showCount: false, hideWhenEmpty: false,
  showTooltip: true, animate: true,
  alwaysHidden: false, alwaysHiddenIds: [], appIcons: {}, autoHideGrace: true,
  collapseOnAppSwitch: true, keepOpenOnExternal: false, arrowEmoji: "", fadeEmojiWhenOpen: true,
  showDivider: true, iconSpacing: "default"
})
// resolve: junk falls back, strings from `omarchy bar set` are understood
const j = m.resolve({ openOn: "<b>x</b>", autoHide: "false", autoHideSeconds: "abc", iconStyle: "nope", openToward: 7, showCount: "true", animate: 0 })
assert.strictEqual(j.openOn, "click")
assert.strictEqual(j.autoHide, false)
assert.strictEqual(j.autoHideSeconds, 10)
assert.strictEqual(j.iconStyle, "chevron")
assert.strictEqual(j.openToward, "auto")
assert.strictEqual(j.showCount, true)
assert.strictEqual(j.animate, true) // 0 is not a boolean; keep default
// resolve: clamping and legacy autoHideSeconds 0 = never
assert.strictEqual(m.resolve({ autoHideSeconds: 9999 }).autoHideSeconds, 300)
assert.strictEqual(m.resolve({ autoHideSeconds: -4 }).autoHideSeconds, 1)
assert.strictEqual(m.resolve({ autoHideSeconds: 0 }).autoHide, false)
assert.strictEqual(m.resolve({ autoHideSeconds: "0" }).autoHide, false)
assert.strictEqual(m.resolve({ autoHideSeconds: "" }).autoHide, true)
// resolve: junk in the newer settings
const junk = m.resolve({ alwaysHiddenIds: ["a.b", 7, "", "a.b", "c.d"], appIcons: { k: "shown", x: "tucked", y: "nope", z: 3 }, iconSpacing: "wide", arrowEmoji: 5 })
assert.deepStrictEqual(junk.alwaysHiddenIds, ["a.b", "c.d"])
assert.deepStrictEqual(junk.appIcons, { k: "shown" })
assert.strictEqual(junk.iconSpacing, "default"); assert.strictEqual(junk.arrowEmoji, "")
assert.deepStrictEqual(m.resolve({ appIcons: ["x"] }).appIcons, {})
assert.deepStrictEqual(m.resolve({ appIcons: { a: "hidden" } }).appIcons, { a: "hidden" })
assert.deepStrictEqual(m.resolve({ alwaysHiddenIds: "a.b", appIcons: "shown" }).alwaysHiddenIds, [])
assert.strictEqual(m.resolve({ alwaysHidden: "true", iconSpacing: "tight" }).alwaysHidden, true)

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
// tag sequences (the England flag) and text presentation stay whole
const england = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}"
assert.strictEqual(m.lastCharacter("a" + england), england)
assert.strictEqual(m.lastCharacter("a\u2764\uFE0E"), "\u2764\uFE0E")
// spaces around it aren't the character
assert.strictEqual(m.resolve({ arrowEmoji: " " }).arrowEmoji, "")
assert.strictEqual(m.resolve({ arrowEmoji: "🦊 " }).arrowEmoji, "🦊")

// direction
assert.strictEqual(m.opensTowardEnd("auto", "end"), false)
assert.strictEqual(m.opensTowardEnd("auto", "center"), false)
assert.strictEqual(m.opensTowardEnd("auto", "start"), true)
assert.strictEqual(m.opensTowardEnd("end", "end"), true)
assert.strictEqual(m.opensTowardEnd("start", "start"), false)

// glyphs: collapsed points where it opens, open points back
assert.strictEqual(m.glyph("chevron", false, false), "")
assert.strictEqual(m.glyph("chevron", false, true), "")
assert.strictEqual(m.glyph("caret", true, false), "")
assert.strictEqual(m.glyph("arrow", true, true), "")
assert.strictEqual(m.glyph("dots", true, true), "")
assert.strictEqual(m.glyph("bogus", false, false), "")

// shownSpan
assert.deepStrictEqual(m.shownSpan(0, 0, 0, 100), { start: 0, length: 0 })
assert.deepStrictEqual(m.shownSpan(20, 0, -80, 100), { start: 20, length: 0 })
assert.deepStrictEqual(m.shownSpan(0, 50, 0, 100), { start: 0, length: 50 })
assert.strictEqual(m.shownSpan(0, 10, 50, 10), null)

// revealTarget: 0 / tucked / full; holdOpen lifts only collapsed to tucked
assert.strictEqual(m.revealTarget("collapsed", false, 60, 100), 0)
assert.strictEqual(m.revealTarget("collapsed", true, 60, 100), 60)
assert.strictEqual(m.revealTarget("open", false, 60, 100), 60)
assert.strictEqual(m.revealTarget("open", true, 60, 100), 60)
assert.strictEqual(m.revealTarget("all", false, 60, 100), 100)
assert.strictEqual(m.revealTarget("all", true, 60, 100), 100)
assert.strictEqual(m.revealTarget("bogus", false, 60, 100), 0)

// revealGeometry
// opening past the arrow: arrow fixed at 0, strip's near end at the clip start
assert.deepStrictEqual(m.revealGeometry(true, 20, 60, 100), { shownAt: 0, chevronAt: 0, clipAt: 20, stripAt: 0 })
assert.deepStrictEqual(m.revealGeometry(true, 20, 0, 100), { shownAt: 0, chevronAt: 0, clipAt: 20, stripAt: 0 })
// opening before it: the arrow rides the clip's end, the strip's near end sits at the clip end
assert.deepStrictEqual(m.revealGeometry(false, 20, 60, 100), { shownAt: 80, chevronAt: 60, clipAt: 0, stripAt: -40 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 0, 100), { shownAt: 20, chevronAt: 0, clipAt: 0, stripAt: -100 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 100, 100), { shownAt: 120, chevronAt: 100, clipAt: 0, stripAt: 0 })
// Shown icons sit on the arrow's other side from the strip, always outside the clip.
assert.deepStrictEqual(m.revealGeometry(true, 20, 60, 100, 30), { shownAt: 0, chevronAt: 30, clipAt: 50, stripAt: 0 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 60, 100, 30), { shownAt: 80, chevronAt: 60, clipAt: 0, stripAt: -40 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 0, 100, 30), { shownAt: 20, chevronAt: 0, clipAt: 0, stripAt: -100 })

// withSetting keeps other keys, does not mutate
const s = { id: "tim.tuck", autoHideSeconds: 5, autoHide: true }
assert.deepStrictEqual(m.withSetting(s, "tim.tuck", "autoHide", false), { id: "tim.tuck", autoHideSeconds: 5, autoHide: false })
assert.strictEqual(s.autoHide, true)
// Switching auto-hide on drops the old "0 seconds = never", which would keep it off
for (const zero of [0, "0"]) {
  const next = m.withSetting({ id: "tim.tuck", autoHideSeconds: zero, openOn: "click" }, "tim.tuck", "autoHide", true)
  assert.deepStrictEqual(next, { id: "tim.tuck", openOn: "click", autoHide: true })
  assert.strictEqual(m.resolve(next).autoHide, true)
}
assert.strictEqual(m.withSetting({ autoHideSeconds: 0 }, "tim.tuck", "animate", false).autoHideSeconds, 0)

// nextMethod: one answer for every bar, so they can't swap states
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

// names
assert.strictEqual(m.prettyName("omarchy.keyboard-layout"), "Keyboard layout")
assert.strictEqual(m.prettyName("com.omastorm.radar"), "Radar")
assert.strictEqual(m.prettyName("vpn"), "Vpn")
assert.strictEqual(m.prettyName(""), "")

// tuckedIds
function layout() {
  return {
    right: [{ id: "tim.tuck", autoHide: false }, { id: "omarchy.clock", format: "HH:mm" }],
    tray: [{ id: "omarchy.bluetooth" }, "omarchy.weather", { id: "omarchy.audio", x: 1 }]
  }
}
assert.deepStrictEqual(m.tuckedIds(layout()), ["omarchy.bluetooth", "omarchy.weather", "omarchy.audio"])
// untuckCommand: ids as arguments, landing on the visible side in tucked order
assert.strictEqual(m.untuckCommand([], "tim.tuck", false), null)
assert.strictEqual(m.untuckCommand(["", 5], "tim.tuck", false), null)
const cmd = m.untuckCommand(["a.one", "b.two"], "tim.tuck", false)
assert.deepStrictEqual(cmd.slice(0, 2), ["sh", "-c"])
assert.deepStrictEqual(cmd.slice(3), ["sh", "tim.tuck", "b.two", "a.one"])
assert.ok(cmd[2].includes("--after") && !cmd[2].includes("a.one"))
assert.ok(m.untuckCommand(["x.y"], "tim.tuck", true)[2].includes("--before"))
// Run it for real against a stand-in `omarchy`, ids with shell metacharacters included.
{
  const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process")
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tuck-test-"))
  const log = path.join(dir, "log")
  fs.writeFileSync(path.join(dir, "omarchy"), `#!/bin/sh\nprintf '%s|' "$@" >> "${log}"; echo >> "${log}"\n`, { mode: 0o755 })
  const run = (ids, towardEnd) => {
    fs.writeFileSync(log, "")
    const c = m.untuckCommand(ids, "tim.tuck", towardEnd)
    cp.execFileSync(c[0], c.slice(1), { env: { ...process.env, PATH: dir + ":" + process.env.PATH } })
    return fs.readFileSync(log, "utf8").trim().split("\n")
  }
  assert.deepStrictEqual(run(["a.one", "b.two"], false), ["bar|move|b.two|--after|tim.tuck|", "bar|move|a.one|--after|tim.tuck|"])
  assert.deepStrictEqual(run(["a.one", "b.two"], true), ["bar|move|a.one|--before|tim.tuck|", "bar|move|b.two|--before|tim.tuck|"])
  assert.deepStrictEqual(run(["x; touch pwned", "$(id)"], true), ["bar|move|x; touch pwned|--before|tim.tuck|", "bar|move|$(id)|--before|tim.tuck|"])
  assert.ok(!fs.existsSync("pwned"))
  fs.rmSync(dir, { recursive: true })
}

// hasStockTray: only outside the tray section counts
assert.strictEqual(m.hasStockTray(null), false)
assert.strictEqual(m.hasStockTray({ right: [{ id: "tim.tuck" }], tray: ["omarchy.tray"] }), false)
assert.strictEqual(m.hasStockTray({ left: ["omarchy.menu"], right: [{ id: "omarchy.tray" }, "tim.tuck"] }), true)
assert.strictEqual(m.hasStockTray({ center: "omarchy.tray" }), false)

// stockTrayEntry: the entry itself, found by the same rule
const stock = { id: "omarchy.tray", hidden: ["x"] }
assert.strictEqual(m.stockTrayEntry({ right: ["tim.tuck", stock] }), stock)
assert.strictEqual(m.stockTrayEntry({ left: ["omarchy.tray"] }), "omarchy.tray")
assert.strictEqual(m.stockTrayEntry({ tray: [stock] }), null)
assert.strictEqual(m.stockTrayEntry(null), null)

// tooltip
const strings = { t: k => k, tn: (k, n) => ({ arg: x => `${k}(${n}):${x}` }) }
// the count is tucked widgets and app icons; "empty" only with nothing tucked or always hidden
assert.strictEqual(m.tooltip(strings, 0, false, false, d, "10"), "tooltip.empty\ntooltip.autoHideOn(10):10\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 3, true, false, m.resolve({ openOn: "hover" }), "10"), "tooltip.show(3):3\ntooltip.hoverMode\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 3, true, true, m.resolve({ autoHide: false }), "10"), "tooltip.hide\ntooltip.autoHideOff\ntooltip.settings")
// only always-hidden content: a click shows nothing, so point at the middle-click
assert.strictEqual(m.tooltip(strings, 0, true, false, d, "10"), "tooltip.onlyHidden\ntooltip.autoHideOn(10):10\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 0, true, true, d, "10"), "tooltip.hide\ntooltip.autoHideOn(10):10\ntooltip.settings")
// while Omarchy's tray holds the section Tuck shows nothing: no count line (the conflict warning leads instead)
assert.strictEqual(m.tooltip(strings, 3, true, false, d, "10", true), "tooltip.autoHideOn(10):10\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 0, false, false, d, "10", true), "tooltip.autoHideOn(10):10\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 3, true, false, d, "10", false), "tooltip.show(3):3\ntooltip.autoHideOn(10):10\ntooltip.settings")

// emptyDropRoom: one widget's worth only while dragging over an empty section
assert.strictEqual(m.emptyDropRoom(0, true, 26), 26)
assert.strictEqual(m.emptyDropRoom(0, false, 26), 0)
assert.strictEqual(m.emptyDropRoom(2, true, 26), 0)
assert.strictEqual(m.emptyDropRoom(0, true, undefined), 0)
assert.strictEqual(m.emptyDropRoom(0, true, -3), 0)

// withSetting: a list replaces the old one, it doesn't merge (stale ids go)
assert.deepStrictEqual(m.withSetting({ id: "tim.tuck", alwaysHiddenIds: ["gone.plugin", "a"] }, "tim.tuck", "alwaysHiddenIds", ["a"]).alwaysHiddenIds, ["a"])

// stripOffsets: near to far [tucked icons][section][hidden icons], laid out from the bar's start
assert.deepStrictEqual(m.stripOffsets(true, 10, 50, 20), { tuckedIconsAt: 0, sectionAt: 10, hiddenIconsAt: 60 })
assert.deepStrictEqual(m.stripOffsets(false, 10, 50, 20), { tuckedIconsAt: 70, sectionAt: 20, hiddenIconsAt: 0 })
assert.deepStrictEqual(m.stripOffsets(false, 0, 0, 0), { tuckedIconsAt: 0, sectionAt: 0, hiddenIconsAt: 0 })

// measuredSlots: in the layout's order, each slot runs to the next one's start, so gaps count
assert.deepStrictEqual(m.measuredSlots([{ id: "b", start: 25 }, { id: "a", start: 2 }, { id: "c", start: 48 }], 71, ["a", "b", "c"]),
  [{ id: "a", length: 25 }, { id: "b", length: 23 }, { id: "c", length: 23 }])
assert.deepStrictEqual(m.measuredSlots([], 0, []), [])
// a zero-width widget ties with its neighbour: the layout says which comes first
assert.deepStrictEqual(m.measuredSlots([{ id: "c", start: 23 }, { id: "b", start: 23 }, { id: "a", start: 0 }], 46, ["a", "b", "c"]),
  [{ id: "a", length: 23 }, { id: "b", length: 0 }, { id: "c", length: 23 }])
// what can't be read is null: a missing or extra id, or positions out of the layout's order
assert.strictEqual(m.measuredSlots([{ id: "a", start: 0 }], 23, ["a", "b"]), null)
assert.strictEqual(m.measuredSlots([{ id: "a", start: 0 }, { id: "x", start: 23 }], 46, ["a"]), null)
assert.strictEqual(m.measuredSlots([{ id: "a", start: 23 }, { id: "b", start: 0 }], 46, ["a", "b"]), null)
assert.strictEqual(m.measuredSlots([{ id: "a", start: NaN }], 23, ["a"]), null)

// splitSection
const slots = [{ id: "a", length: 10 }, { id: "b", length: 10 }, { id: "c", length: 10 }, { id: "d", length: 10 }]
assert.deepStrictEqual(m.splitSection(slots, ["c", "d"], true), { tucked: ["a", "b"], hidden: ["c", "d"], tuckedLength: 20, hiddenLength: 20 })
assert.deepStrictEqual(m.splitSection(slots, ["b", "d"], true).hidden, ["d"])            // b is outside the run
assert.deepStrictEqual(m.splitSection(slots, ["c", "d"], false).hidden, [])
assert.deepStrictEqual(m.splitSection(slots, ["c", "d"], false).tuckedLength, 40)
assert.deepStrictEqual(m.splitSection(slots, ["gone.plugin", "d"], true).hidden, ["d"])  // stale id ignored
assert.deepStrictEqual(m.splitSection([], ["x"], true), { tucked: [], hidden: [], tuckedLength: 0, hiddenLength: 0 })
assert.deepStrictEqual(m.splitSection(slots, ["a", "b", "c", "d"], true).tucked, [])

// movedId
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "c", "b"]) !== null, true)
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "b", "c", "n"]), "n")
assert.strictEqual(m.movedId(["a", "b", "c", "d"], ["d", "c", "b", "a"]), null)
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "b", "c"]), null)
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "b"]), null)
assert.strictEqual(m.movedId(["a", "b", "c"], ["c", "a", "b"]), "c")
// an adjacent swap could be either; take the one that came nearer, so nothing hides by surprise
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "c", "b"]), "c")

// a hint (the widget the bar says is being dragged) settles it, if it explains the change
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "c", "b"], "b"), "b")
assert.strictEqual(m.movedId(["a", "b", "c"], ["a", "c", "b"], "a"), "c")
assert.strictEqual(m.movedId(["a", "b", "c"], ["c", "a", "b"], "a"), "c")
assert.strictEqual(m.movedId(["a", "b"], ["a", "b", "n"], "a"), "n")
assert.strictEqual(m.movedId(["a", "b", "c", "d"], ["d", "c", "b", "a"], "a"), null)

// reconcileHidden: drag rules (near→far order; hidden run at the far end)
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "a", "d"], ["c", "d"]), ["c", "a", "d"])   // dropped between c and d: hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "d", "a"], ["c", "d"]), ["c", "d", "a"])   // beyond the last: hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "a", "b", "c"], ["c", "d"]), ["c"])             // hidden among tucked: tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "a", "c", "d"], ["c", "d"]), ["c", "d"])        // at the split, was tucked: stays
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d", "c"], ["c", "d"]), ["d", "c"])        // reorder inside hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["a", "b", "n", "c"], ["c"]), ["c"])                       // new arrival at the split: tucked
// not one drag: only the run the new order shows is stored. Ruling (fix round 1) overrides the brief's ["c", "d"]:
// reversed, c and d sit outside the run, so they were already tucked; dropping them keeps that.
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "c", "b", "a"], ["c", "d"]), [])
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["a", "b"], ["c"]), [])                                    // untucked: dropped
// an adjacent swap across the split: the hint says which widget was dragged
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "c", "b", "d"], ["c", "d"], "b"), ["c", "b", "d"])  // b dragged past c: hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "c", "b", "d"], ["c", "d"], "c"), ["d"])            // c dragged before b: tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "c", "b", "d"], ["c", "d"]), ["d"])                 // no hint: the nearer one
// a hidden widget dropped at the split (just nearer than the run) keeps its status
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "d", "b", "c"], ["b", "c", "d"]), ["d", "b", "c"])
// a newcomer dropped between hidden ones is hidden
assert.deepStrictEqual(m.reconcileHidden(["a", "c", "d"], ["a", "c", "n", "d"], ["c", "d"]), ["c", "n", "d"])
// Review focus 3: several moves at once (CLI, hand edit): nothing new is hidden, the stored list is the run
// that shows, and ids no longer in the section go
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["c", "a", "d", "b"], ["c", "d"]), [])
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d", "c"], ["c", "d"]), ["d", "c"])
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "a", "b"], ["c", "d"]), [])
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d"], ["c", "d"]), ["d"])
// Review scenario A: c is listed but outside the run (tucked); dragged to the split it stays tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "c", "b", "d"], ["a", "b", "c", "d"], ["c", "d"], "c"), ["d"])
// Review scenario B: after a reversing hand edit, two drags that touch neither c nor d hide nothing
{
  let list = m.reconcileHidden(["a", "b", "c", "d"], ["d", "c", "b", "a"], ["c", "d"])
  assert.deepStrictEqual(list, [])
  list = m.reconcileHidden(["d", "c", "b", "a"], ["a", "d", "c", "b"], list, "a")
  assert.deepStrictEqual(list, [])
  list = m.reconcileHidden(["a", "d", "c", "b"], ["b", "a", "d", "c"], list, "b")
  assert.deepStrictEqual(list, [])
  // the same drags with the stale list never rewritten (another instance wrote nothing) still hide nothing
  assert.deepStrictEqual(m.reconcileHidden(["d", "c", "b", "a"], ["a", "d", "c", "b"], ["c", "d"], "a"), [])
  assert.deepStrictEqual(m.reconcileHidden(["a", "d", "c", "b"], ["b", "a", "d", "c"], ["c", "d"], "b"), [])
}
// Removals (untuck, drag out): a widget leaving doesn't break the run for the ones nearer than it
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "c"], ["c", "d"]), ["c"])            // the far hidden one leaves
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d"], ["b", "c", "d"]), ["b", "d"])   // one from the middle of the run
// ...but one that leaves doesn't join a listed-but-tucked widget to the run (review round 3)
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d"], ["b", "d"]), ["d"])   // c untucked: b stays tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b"], ["b"]), [])               // c, d untucked: b stays tucked
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "c", "d"], ["b", "d"]), ["d"])   // b itself leaves
// a multi-id untuck, replayed one layout at a time (the sh loop moves one id per step), both orders
{
  let list = ["b", "c", "d"]
  list = m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "c"], list); assert.deepStrictEqual(list, ["b", "c"])
  list = m.reconcileHidden(["a", "b", "c"], ["a", "b"], list); assert.deepStrictEqual(list, ["b"])
  list = ["b", "c", "d"]
  list = m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d"], list); assert.deepStrictEqual(list, ["b", "d"])
  list = m.reconcileHidden(["a", "b", "d"], ["a", "b"], list); assert.deepStrictEqual(list, ["b"])
  // untucking a tucked and a hidden one together
  list = ["c", "d"]
  list = m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "d"], list); assert.deepStrictEqual(list, ["c", "d"])
  list = m.reconcileHidden(["b", "c", "d"], ["b", "c"], list); assert.deepStrictEqual(list, ["c"])
}
// with the always-hidden section off (enabled false), a drag rewrites nothing: ids that left are pruned, the rest kept as listed
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "d", "a"], ["c", "d"], "a", {}, false), ["c", "d"])   // would hide a
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["d", "a", "b", "c"], ["c", "d"], "d", {}, false), ["c", "d"])   // would tuck d
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "c"], ["b", "d", "c"], null, {}, false), ["b", "c"])  // d left: pruned, order kept
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "c", "d", "a"], ["c", "d"], "a", {}, true), ["c", "d", "a"]) // on: as before
// a move Tuck made itself (setWidgetPlace, flip) carries its intent: honoured at the split
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["b", "a", "c", "d"], ["c", "d", "a"], "a", { a: "hidden" }), ["a", "c", "d"])
// tucking d from [c, d]: the list [c] is written first, while d still sits at the far end
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c", "d"], ["a", "b", "d", "c"], ["c"], "d", { d: "tucked" }), ["c"])
// a flip's moves one at a time: c, then d, to the new far end
assert.deepStrictEqual(m.reconcileHidden(["d", "c", "b", "a"], ["d", "b", "a", "c"], ["c", "d"], "c", { c: "hidden", d: "hidden" }), ["c"])
assert.deepStrictEqual(m.reconcileHidden(["d", "b", "a", "c"], ["b", "a", "d", "c"], ["c"], "d", { d: "hidden" }), ["d", "c"])
// moves Tuck made, seen as one change (no single moved id): the intended ones count
assert.deepStrictEqual(m.reconcileHidden(["d", "c", "b", "a"], ["b", "a", "d", "c"], ["c", "d"], "", { c: "hidden", d: "hidden" }), ["d", "c"])
// Review focus 4: stale ids are dropped whenever the list is written
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["b", "a", "c"], ["gone.plugin", "c"]), ["c"])
assert.deepStrictEqual(m.reconcileHidden(["a", "b", "c"], ["c", "b", "a"], ["gone.plugin", "c"]), [])
assert.deepStrictEqual(m.keepPresent(["gone.plugin", "c", "a", "c"], ["a", "b", "c"]), ["c", "a"])
assert.deepStrictEqual(m.keepPresent(undefined, ["a"]), [])

// placeCommands: put the widget at the split
const mv = (id, n) => ["omarchy", "bar", "move", id, "--section", "tray", "--index", String(n)]
assert.deepStrictEqual(m.placeCommands("a", true, ["a", "b", "c", "d"], ["c", "d"], true), [mv("a", 1)])   // near→far [b,a,c,d]
assert.deepStrictEqual(m.placeCommands("a", true, ["a", "b", "c", "d"], ["c", "d"], false), [mv("a", 2)])  // bar order [d,c,a,b]
assert.deepStrictEqual(m.placeCommands("a", true, ["a", "b", "c", "d"], ["c", "d", "a"], true), [mv("a", 1)])  // list already written
assert.deepStrictEqual(m.placeCommands("a", true, ["a", "b", "c", "d"], [], true), [mv("a", 3)])           // first hidden: to the far end
assert.deepStrictEqual(m.placeCommands("a", true, ["a", "b", "c", "d"], [], false), [mv("a", 0)])
assert.deepStrictEqual(m.placeCommands("b", true, ["a", "b", "c", "d"], ["c", "d"], true), [])            // already at the split
assert.deepStrictEqual(m.placeCommands("d", true, ["a", "b", "c", "d"], [], true), [])                    // already at the far end
assert.deepStrictEqual(m.placeCommands("d", false, ["a", "b", "c", "d"], ["c", "d"], true), [mv("d", 2)]) // tucking the far one: to the split
assert.deepStrictEqual(m.placeCommands("d", false, ["a", "b", "c", "d"], ["c", "d"], false), [mv("d", 1)])
assert.deepStrictEqual(m.placeCommands("c", false, ["a", "b", "c", "d"], ["c", "d"], true), [])           // already at the split
assert.deepStrictEqual(m.placeCommands("a", false, ["a", "b", "c", "d"], ["c", "d"], true), [])           // already tucked
assert.deepStrictEqual(m.placeCommands("x", true, ["a", "b"], [], true), [])                             // not in the section
// Review scenario C: b is listed but tucked; hiding c needs no move and stores only the run that shows
assert.deepStrictEqual(m.placeCommands("c", true, ["a", "b", "c", "d"], ["b", "d"], true), [])
assert.deepStrictEqual(m.placeList("c", true, ["a", "b", "c", "d"], ["b", "d"]), ["c", "d"])
assert.deepStrictEqual(m.placeList("a", true, ["a", "b", "c", "d"], ["c", "d"]), ["a", "c", "d"])
assert.deepStrictEqual(m.placeList("d", false, ["a", "b", "c", "d"], ["c", "d"]), ["c"])
assert.deepStrictEqual(m.placeList("a", false, ["a", "b", "c", "d"], ["a", "d"]), ["d"])
assert.deepStrictEqual(m.placeList("x", true, ["a", "b"], ["b", "gone"]), ["b"])

// flipCommands: after the direction flips, the hidden run sits at the new near end; move it to the far end,
// keeping the bar order. `order` is near→far under the new direction.
// bar order [a,b,c,d], hidden c,d were far (index 0 near); now index 0 is far
assert.deepStrictEqual(m.flipCommands(["d", "c", "b", "a"], ["c", "d"], false), [mv("c", 0), mv("d", 1)])
// bar order [c,d,a,b], hidden c,d were far (index 0 far); now index 0 is near
assert.deepStrictEqual(m.flipCommands(["c", "d", "a", "b"], ["c", "d"], true), [mv("c", 3), mv("d", 3)])
assert.deepStrictEqual(m.flipCommands(["a", "b", "c", "d"], ["c", "d"], true), [])     // already at the far end
assert.deepStrictEqual(m.flipCommands(["a", "b", "c", "d"], [], true), [])
assert.deepStrictEqual(m.flipCommands(["a", "b"], ["a", "b"], true), [])               // all hidden: nothing to move
// a listed id outside the run stays where it is
assert.deepStrictEqual(m.flipCommands(["d", "a", "c", "b"], ["c", "d"], true), [mv("d", 3)])
// hiddenRun: the run the flip moves, from the near end
assert.deepStrictEqual(m.hiddenRun(["d", "a", "c", "b"], ["c", "d"], true), ["d"])
assert.deepStrictEqual(m.hiddenRun(["a", "b", "c", "d"], ["c", "d"], false), ["c", "d"])

// Run the place and flip commands against a model of `omarchy bar move --index` (remove, then insert).
{
  const apply = (bar, cmds) => {
    const out = bar.slice()
    for (const c of cmds) { const id = c[3]; out.splice(out.indexOf(id), 1); out.splice(Number(c[7]), 0, id) }
    return out
  }
  const near = (bar, zero) => zero ? bar.slice() : bar.slice().reverse()
  for (const zero of [true, false]) {
    for (const id of ["a", "b", "c", "d"]) {
      // the last two list ids outside the run (a, b): they are tucked and must stay so
      for (const hidden of [[], ["d"], ["c", "d"], ["b", "c", "d"], ["a", "d"], ["b", "d"]]) {
        const effective = m.hiddenRun(["a", "b", "c", "d"], hidden, false)
        for (const toHidden of [true, false]) {
          const bar = near(["a", "b", "c", "d"], zero)   // bar order whose near→far is a,b,c,d
          const list = m.placeList(id, toHidden, ["a", "b", "c", "d"], hidden)
          const after = near(apply(bar, m.placeCommands(id, toHidden, ["a", "b", "c", "d"], hidden, zero)), zero)
          const run = m.splitSection(after.map(x => ({ id: x, length: 1 })), list, true).hidden
          const want = effective.filter(x => x !== id).concat(toHidden ? [id] : []).sort()
          assert.deepStrictEqual(run.slice().sort(), want, `${id} ${toHidden} ${hidden} ${zero}`)
          assert.deepStrictEqual(list.slice().sort(), want, `stored list ${id} ${toHidden} ${hidden} ${zero}`)
        }
      }
    }
    // flipping moves the hidden run to the new far end and keeps everything's status
    const bar = zero ? ["c", "d", "a", "b"] : ["a", "b", "c", "d"]
    const after = near(apply(bar, m.flipCommands(near(bar, zero), ["c", "d"], zero)), zero)
    assert.deepStrictEqual(m.splitSection(after.map(x => ({ id: x, length: 1 })), ["c", "d"], true).hidden.slice().sort(), ["c", "d"])
  }
}

// closing: auto-hide
const base = { openedAt: 0, seconds: 10, held: false, lastHeldAt: null, grace: true }
assert.strictEqual(m.autoHideDue({ ...base, now: 9999 }), false)
assert.strictEqual(m.autoHideDue({ ...base, now: 10000 }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 15000, held: true }), false)
assert.strictEqual(m.autoHideDue({ ...base, now: 13000, lastHeldAt: 12000 }), false)    // inside the 2 s grace
assert.strictEqual(m.autoHideDue({ ...base, now: 14000, lastHeldAt: 12000 }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 13000, lastHeldAt: 12000, grace: false }), true)
assert.strictEqual(m.autoHideDue({ ...base, now: 10500, lastHeldAt: 5000 }), true)      // held only before the deadline: no grace
// closing: app switch
const sw = { openOn: "click", enabled: true, previousApp: "firefox", app: "kitty", held: false, grace: true, pointerAwayMs: 5000 }
assert.strictEqual(m.appSwitchCloses(sw), true)
assert.strictEqual(m.appSwitchCloses({ ...sw, app: "firefox" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, app: "" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, openOn: "hover" }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, enabled: false }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, held: true }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, pointerAwayMs: 1999 }), false)
assert.strictEqual(m.appSwitchCloses({ ...sw, pointerAwayMs: 0, grace: false }), true)
// closing: external displays
for (const n of ["eDP-1", "LVDS-1", "DSI-1"]) assert.strictEqual(m.isBuiltInScreen(n), true)
for (const n of ["HDMI-A-1", "DP-2", "HEADLESS-2", ""]) assert.strictEqual(m.isBuiltInScreen(n), false)
assert.strictEqual(m.closesByItself(true, "HDMI-A-1"), false)
assert.strictEqual(m.closesByItself(true, "eDP-1"), true)
assert.strictEqual(m.closesByItself(false, "HDMI-A-1"), true)

// appearance: the arrow
const e = m.resolve({ arrowEmoji: "🦊" })
assert.strictEqual(m.arrowText(e, true, false), "🦊")
assert.strictEqual(m.arrowText(e, false, true), "🦊")
assert.strictEqual(m.arrowText(m.resolve({}), false, false), m.glyph("chevron", false, false))
assert.strictEqual(m.arrowText(m.resolve({ iconStyle: "dots" }), true, true), m.glyph("dots", true, true))
assert.strictEqual(m.arrowOpacity(e, true), 0.45)
assert.strictEqual(m.arrowOpacity(e, false), 1)
assert.strictEqual(m.arrowOpacity(m.resolve({ arrowEmoji: "🦊", fadeEmojiWhenOpen: false }), true), 1)
assert.strictEqual(m.arrowOpacity(m.resolve({}), true), 1)
// appearance: what counts
assert.strictEqual(m.countShown(2, 3), 5)
assert.strictEqual(m.hasHiddenContent(0, 0), false)
assert.strictEqual(m.hasHiddenContent(0, 1), true)
assert.strictEqual(m.hasHiddenContent(1, 0), true)
// appearance: the arrow hides only when asked, empty, closed and without settings
const hide = m.resolve({ hideWhenEmpty: true })
assert.strictEqual(m.arrowHidden(hide, false, false, false), true)
assert.strictEqual(m.arrowHidden(hide, true, false, false), false)
assert.strictEqual(m.arrowHidden(hide, false, true, false), false)   // open, or a drag
assert.strictEqual(m.arrowHidden(hide, false, false, true), false)   // settings open
assert.strictEqual(m.arrowHidden(m.resolve({}), false, false, false), false)
// appearance: dividers
const split = m.resolve({ alwaysHidden: true })
assert.deepStrictEqual(m.dividers(split, "collapsed", false, 50, 2), { solid: false, dashed: false })
assert.deepStrictEqual(m.dividers(split, "open", true, 50, 2), { solid: true, dashed: false })
assert.deepStrictEqual(m.dividers(split, "all", true, 50, 2), { solid: true, dashed: true })
assert.deepStrictEqual(m.dividers(split, "all", true, 50, 0), { solid: true, dashed: false })
assert.deepStrictEqual(m.dividers(m.resolve({}), "all", true, 50, 2), { solid: true, dashed: false })
assert.deepStrictEqual(m.dividers(m.resolve({ alwaysHidden: true, showDivider: false }), "all", true, 50, 2),
  { solid: false, dashed: true })
// nothing tucked: the dashed line sits beside the arrow, so the solid one gives way
assert.deepStrictEqual(m.dividers(split, "all", true, 0, 2), { solid: false, dashed: true })

// appearance: the dashed line stays inside the strip, so the clip never cuts it
assert.strictEqual(m.splitLinePosition(true, 138, 92), 92)
assert.strictEqual(m.splitLinePosition(false, 138, 92), 45)     // the mirror image
assert.strictEqual(m.splitLinePosition(true, 138, 0), 0)
assert.strictEqual(m.splitLinePosition(false, 138, 0), 137)
assert.strictEqual(m.splitLinePosition(true, 138, 138), 137)
assert.strictEqual(m.splitLinePosition(false, 138, 138), 0)
assert.strictEqual(m.splitLinePosition(false, 0, 0), 0)

console.log("model tests: ok")
