// Works out when each shot starts from lib/timing.js and writes cues.json for the sound. Run: node cues.cjs
const fs = require("fs"), path = require("path"), vm = require("vm");
const box = { console }; box.window = box; vm.createContext(box);
for (const f of ["timing", "ink", "cast", "film"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "lib", f + ".js"), "utf8") + (f === "ink" ? "\n;window.Ink=window.Ink||Ink;" : f === "cast" ? "\n;window.Cast=window.Cast||Cast;" : ""), box);
fs.writeFileSync(path.join(__dirname, "cues.json"), JSON.stringify({ cues: box.CUES, timing: box.TIMING }, null, 1));
console.log("cues.json written, film is " + box.CUES.end.toFixed(1) + " seconds");
