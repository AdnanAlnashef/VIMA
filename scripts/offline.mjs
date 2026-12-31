import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const source = readFileSync("scripts/worker.js", "utf8");
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name !== "sw.js")
  .map(entry => (entry.parentPath + "/" + entry.name).replaceAll("\\", "/").slice("dist/".length))
  .sort();
const inventory = files.map(file => [file,
  "sha256-" + createHash("sha256").update(readFileSync("dist/" + file)).digest("base64")]);
const version = createHash("sha256").update(source).update(JSON.stringify(inventory)).digest("hex");
writeFileSync("dist/sw.js", "const version = " + JSON.stringify(version) +
  ";\nconst inventory = " + JSON.stringify(inventory) + ";\n" + source);
