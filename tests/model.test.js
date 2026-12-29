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
assert.deepStrictEqual(m.revealGeometry(true, 20, 60, 100), { chevronAt: 0, clipAt: 20, stripAt: 0 })
assert.deepStrictEqual(m.revealGeometry(true, 20, 0, 100), { chevronAt: 0, clipAt: 20, stripAt: 0 })
// opening before it: the arrow rides the clip's end, the strip's near end sits at the clip end
assert.deepStrictEqual(m.revealGeometry(false, 20, 60, 100), { chevronAt: 60, clipAt: 0, stripAt: -40 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 0, 100), { chevronAt: 0, clipAt: 0, stripAt: -100 })
assert.deepStrictEqual(m.revealGeometry(false, 20, 100, 100), { chevronAt: 100, clipAt: 0, stripAt: 0 })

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

// tooltip
const strings = { t: k => k, tn: (k, n) => ({ arg: x => `${k}(${n}):${x}` }) }
assert.strictEqual(m.tooltip(strings, 0, false, d, "10"), "tooltip.empty\ntooltip.autoHideOn(10):10\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 3, false, m.resolve({ openOn: "hover" }), "10"), "tooltip.show(3):3\ntooltip.hoverMode\ntooltip.settings")
assert.strictEqual(m.tooltip(strings, 3, true, m.resolve({ autoHide: false }), "10"), "tooltip.hide\ntooltip.autoHideOff\ntooltip.settings")

// emptyDropRoom: one widget's worth only while dragging over an empty section
assert.strictEqual(m.emptyDropRoom(0, true, 26), 26)
assert.strictEqual(m.emptyDropRoom(0, false, 26), 0)
assert.strictEqual(m.emptyDropRoom(2, true, 26), 0)
assert.strictEqual(m.emptyDropRoom(0, true, undefined), 0)
assert.strictEqual(m.emptyDropRoom(0, true, -3), 0)

console.log("model tests: ok")
