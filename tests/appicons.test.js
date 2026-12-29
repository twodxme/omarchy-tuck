const assert = require("assert")
const a = require("./load")("AppIconModel.js")

// Keys: the id without digits, else the title the same way.
assert.strictEqual(a.iconKey({ id: "chrome_status_icon_12", title: "x" }), "chrome_status_icon_")
assert.strictEqual(a.iconKey({ id: "123", title: "Discord 2" }), "Discord")
assert.strictEqual(a.iconKey({ id: "", title: "" }), "")
assert.strictEqual(a.iconKey({}), "")

// Places.
assert.strictEqual(a.placeOf("", { "": "shown" }), "tucked")
assert.strictEqual(a.placeOf("k", { k: "hidden" }), "hidden")
assert.strictEqual(a.placeOf("k", {}), "tucked")
const it = (id, extra) => Object.assign({ id, title: "", status: 1 }, extra)
const twins = [it("chrome_status_icon_1"), it("chrome_status_icon_2")]
const sorted = a.byPlace(twins, { chrome_status_icon_: "shown" }, true)
assert.strictEqual(sorted.shown.length, 2)
assert.deepStrictEqual(a.byPlace([it("x")], { x: "hidden" }, false).tucked.length, 1)
assert.strictEqual(a.byPlace([it("x")], { x: "hidden" }, true).hidden.length, 1)
assert.strictEqual(a.byPlace([it(""), it("7")], {}, true).tucked.length, 2)
assert.deepStrictEqual(a.withPlace({ k: "shown" }, "k", "tucked"), {})
assert.deepStrictEqual(a.withPlace({}, "", "shown"), {})
const places = { k: "shown" }
assert.deepStrictEqual(a.withPlace(places, "j", "hidden"), { k: "shown", j: "hidden" })
assert.deepStrictEqual(places, { k: "shown" })

// What Omarchy's tray leaves out, so does Tuck.
assert.strictEqual(a.visibleItems([it("p", { status: 0 }), it("localsend_77"), it("ok")], {}, 0).length, 1)
assert.strictEqual(a.ownedByOmarchy(it("dropbox"), { right: [{ id: "omarchy.dropbox" }] }), true)
assert.strictEqual(a.ownedByOmarchy(it("dropbox"), { right: [] }), false)
assert.strictEqual(a.ownedByOmarchy(it("x", { tooltipTitle: "Superwhisper" }), { tray: ["superwhisper.panel"] }), true)

// App-supplied text.
assert.strictEqual(a.plainText("  <b>Hi</b>\n\tthere\u0007 "), "<b>Hi</b> there")
assert.strictEqual(a.plainText("a \u0007 b\u0085c"), "a bc")
assert.strictEqual(a.plainText(undefined), "")
assert.strictEqual(a.plainText("x".repeat(300)).length, 200)
assert.strictEqual(a.plainText("abcdef", 3), "abc")

// Spacing.
assert.strictEqual(a.iconExtent("default", 30, 16), 30)
assert.strictEqual(a.iconExtent("compact", 30, 16), 26)
assert.strictEqual(a.iconExtent("tight", 30, 16), 21)
assert.strictEqual(a.iconExtent("tight", 18, 16), 18)

// Clicks, as Omarchy's tray: left activates (or opens a menu-only item's menu),
// right opens the menu, middle runs the secondary action.
assert.strictEqual(a.clickAction("left", false), "activate")
assert.strictEqual(a.clickAction("left", true), "menu")
assert.strictEqual(a.clickAction("right", false), "menu")
assert.strictEqual(a.clickAction("right", true), "menu")
assert.strictEqual(a.clickAction("middle", false), "secondary")
assert.strictEqual(a.clickAction("middle", true), "secondary")
assert.strictEqual(a.clickAction("back", false), "")

// A menu stays only while its item is still listed.
const one = it("one"), two = it("two")
assert.strictEqual(a.listed([one, two], two), true)
assert.strictEqual(a.listed([one], two), false)
assert.strictEqual(a.listed([one], null), false)
assert.strictEqual(a.listed(null, one), false)

// Whether an icon in a place is on screen in a mode.
assert.strictEqual(a.placeShows("shown", "collapsed", false), true)
assert.strictEqual(a.placeShows("tucked", "collapsed", false), false)
assert.strictEqual(a.placeShows("tucked", "collapsed", true), true)
assert.strictEqual(a.placeShows("tucked", "open", false), true)
assert.strictEqual(a.placeShows("hidden", "open", true), false)
assert.strictEqual(a.placeShows("hidden", "all", false), true)
assert.strictEqual(a.placeShows("tucked", "all", false), true)

// The root menu's first rows that only repeat the item: a submenu named
// after it, and separators at the top. Inside a submenu every row is real.
const entry = (text, extra) => Object.assign({ text, hasChildren: false, isSeparator: false }, extra)
assert.strictEqual(a.menuRowHidden(true, 0, entry("Tailscale", { hasChildren: true }), "tailscale"), true)
assert.strictEqual(a.menuRowHidden(true, 0, entry("Tailscale"), "Tailscale"), false)
assert.strictEqual(a.menuRowHidden(true, 1, entry("Tailscale", { hasChildren: true }), "Tailscale"), false)
assert.strictEqual(a.menuRowHidden(false, 0, entry("Tailscale", { hasChildren: true }), "Tailscale"), false)
assert.strictEqual(a.menuRowHidden(true, 1, entry("", { isSeparator: true }), "x"), true)
assert.strictEqual(a.menuRowHidden(true, 2, entry("", { isSeparator: true }), "x"), false)
assert.strictEqual(a.menuRowHidden(false, 0, entry("", { isSeparator: true }), "x"), false)
assert.strictEqual(a.menuRowHidden(true, 0, null, "x"), false)

// Labels come from the id (titles are often changing status text), digits
// gone, underscores as spaces, first letter capitalized; the title only
// when the id gives nothing.
assert.strictEqual(a.iconLabel(it("tailscale", { title: "Connected to x" })), "Tailscale")
assert.strictEqual(a.iconLabel(it("chrome_status_icon_12")), "Chrome status icon")
assert.strictEqual(a.iconLabel(it("", { title: "Discord 2" })), "Discord 2")
assert.strictEqual(a.iconLabel(it("42", { title: "<b>X</b>\ny" })), "<b>X</b> y")
assert.strictEqual(a.iconLabel(it("", { title: "" })), "")

// The settings popup's rows: one per key, in the tray's order, with the
// full id for a tooltip; an icon without a key can't be placed, so has no row.
assert.deepStrictEqual(a.placementRows([
  it("tailscale", { title: "Connected to x" }), it("tailscale", { title: "Connected to x" }),
  it("nm-applet", { title: "Network" }), it("", { title: "" }), it("steam_4")
], { "nm-applet": "shown", steam_: "hidden" }, false), [
  { key: "tailscale", id: "tailscale", label: "Tailscale", place: "tucked" },
  { key: "nm-applet", id: "nm-applet", label: "Nm-applet", place: "shown" },
  { key: "steam_", id: "steam_4", label: "Steam", place: "tucked" }
])
assert.strictEqual(a.placementRows([it("steam_4")], { steam_: "hidden" }, true)[0].place, "hidden")
assert.deepStrictEqual(a.placementRows(null, {}, true), [])

// Taking over from the stock tray: pinned becomes shown, hidden becomes
// always hidden (and wins over pinned), keyed like Tuck's own icons.
assert.deepStrictEqual(a.importStockTray({ id: "omarchy.tray", pinned: ["nm-applet"], hidden: ["steam_3", "nm-applet"] }),
  { appIcons: { "nm-applet": "hidden", "steam_": "hidden" }, alwaysHidden: true })
assert.deepStrictEqual(a.importStockTray({ id: "omarchy.tray", pinned: ["nm-applet"] }),
  { appIcons: { "nm-applet": "shown" }, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray({ id: "omarchy.tray" }), { appIcons: {}, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray("omarchy.tray"), { appIcons: {}, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray(null), { appIcons: {}, alwaysHidden: false })
assert.deepStrictEqual(a.importStockTray({ pinned: "x", hidden: [5, ""] }), { appIcons: {}, alwaysHidden: false })

// A chip click changes the place only when it picks another one: the host
// ButtonGroup reports the already-selected chip too.
assert.strictEqual(a.placeChange("tucked", "tucked"), null)
assert.strictEqual(a.placeChange("hidden", "hidden"), null)
assert.strictEqual(a.placeChange("tucked", "hidden"), "hidden")
assert.strictEqual(a.placeChange("shown", "tucked"), "tucked")

console.log("app icon tests: ok")
