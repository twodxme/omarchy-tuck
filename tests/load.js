// Loads a `.pragma library` file into node, which can't parse the pragma.
const fs = require("fs")
const path = require("path")

module.exports = function load(relativePath) {
  const src = fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8")
  const mod = { exports: {} }
  new Function("module", src.replace(/^\.pragma library\s*/, ""))(mod)
  return mod.exports
}
