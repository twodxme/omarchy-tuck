// The same facts live in several files; this keeps them in step.
const assert = require("assert")
const fs = require("fs")
const path = require("path")
const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8")

const m = require("./load")("TuckModel.js")
const manifest = JSON.parse(read("manifest.json"))
const readme = read("README.md")
const en = JSON.parse(read("i18n/en.json"))

// Defaults: the manifest, its schema and the code agree.
const defaults = m.resolve({})
assert.deepStrictEqual(manifest.barWidget.defaults, defaults)
// The two data keys are written by Tuck itself, so they have no schema field.
const { alwaysHiddenIds, appIcons, ...userFacing } = defaults
assert.deepStrictEqual(Object.fromEntries(manifest.barWidget.schema.map(f => [f.key, f.defaultValue])), userFacing)

// Choices and limits.
const field = key => manifest.barWidget.schema.find(f => f.key === key)
assert.deepStrictEqual(field("openOn").options, m.OPEN_ON)
assert.deepStrictEqual(field("iconStyle").options, m.ICON_STYLES)
assert.deepStrictEqual(field("openToward").options, m.OPEN_TOWARD)
assert.deepStrictEqual(field("iconSpacing").options, m.ICON_SPACINGS)
assert.strictEqual(m.resolve({ autoHideSeconds: -1 }).autoHideSeconds, field("autoHideSeconds").min)
assert.strictEqual(m.resolve({ autoHideSeconds: 1e6 }).autoHideSeconds, field("autoHideSeconds").max)

// The version this branch ships.
assert.strictEqual(manifest.version, "1.2.0")

// The README documents every setting and the current version.
for (const key of Object.keys(defaults)) assert.ok(readme.includes("| `" + key + "` |"), "README is missing " + key)
assert.ok(readme.includes("- **" + manifest.version + ":**"), "README changelog is missing " + manifest.version)

// Every string the code asks for exists, and every string is used.
const code = read("Tuck.qml") + read("TuckSettings.qml") + read("TuckModel.js") + read("AppIconModel.js")
  + read("AppIcons.qml") + read("AppIconMenu.qml") + read("DividerLine.qml")
const used = new Set(code.match(/"(?:tooltip|settings)\.[A-Za-z.]*[A-Za-z]"/g).map(s => s.slice(1, -1)))
for (const style of m.ICON_STYLES) used.add("settings.iconStyle." + style)
for (const p of ["shown", "tucked", "hidden"]) used.add("settings.place." + p)
assert.deepStrictEqual([...used].filter(k => !(k in en)), [], "missing from en.json")
assert.deepStrictEqual(Object.keys(en).filter(k => !used.has(k)), [], "unused in en.json")

console.log("consistency tests: ok")
