// Checks the French translation: `npm run check:i18n`.
//
// Fails when a line of the site has no French, when the French loses or invents a {placeholder}, when an
// entry is no longer used, or when words appear on screen without going through the translator.
// `--list` prints the lines that have no French yet.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const { parse } = require("next/dist/compiled/babel/parser");

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return path.endsWith(join("i18n", "fr")) ? [] : files(path);
    return /\.jsx?$/.test(entry.name) ? [path] : [];
  });

/** Words that are the same in both languages, or are names. */
const SAME = new Set(["TikEventz", "Tik", "Eventz", "TikMoney", "ID", "QR", "CSV", "PDF", "SMS", "BIF", "Lumicash", "EN", "FR", "English", "Français", "VIP", "Burundi", "Rwanda", "Bearer"]);
/** Addresses and number patterns are not words. */
const NOT_WORDS = /^(\S+@\S+|https?:\S*|\d+x+)$/;
/** Attributes and properties whose text a person reads. */
const SHOWN = new Set(["aria-label", "aria-description", "placeholder", "title", "alt", "label", "hint", "text", "subtitle", "legend", "empty", "search", "head", "action", "back", "message", "description", "name", "does"]);
const SETTERS = /^(setError|setNotice|setMessage|setReason|fail|Error)$/;

const used = new Map(); // English key -> where it is used
const plurals = new Set();
const loose = [];

const words = (value) =>
  !NOT_WORDS.test(value.trim()) && /[A-Za-zÀ-ÿ]{2,}/.test(value) && value.split(/[^A-Za-zÀ-ÿ]+/).some((word) => word.length > 1 && !SAME.has(word));
/** A sentence or a heading, not a class list, a path or a code. */
const sentence = (value) => words(value) && /^[A-Z“(]|[a-z]{3,}[.?!:]$/.test(value.trim()) && !/^[A-Z0-9_]+$/.test(value.trim());

const literal = (node) =>
  node?.type === "StringLiteral" ? node.value : node?.type === "TemplateLiteral" && !node.expressions.length ? node.quasis[0].value.cooked : null;

/** Every fixed string an argument may turn out to be. */
function literals(node) {
  if (!node) return [];
  if (node.type === "ConditionalExpression") return [...literals(node.consequent), ...literals(node.alternate)];
  if (node.type === "LogicalExpression") return [...literals(node.left), ...literals(node.right)];
  const value = literal(node);
  return value === null ? [] : [value];
}

for (const file of files(join(root, "app"))) {
  const source = readFileSync(file, "utf8");
  const tree = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const where = (node) => `${relative(root, file)}:${node.loc.start.line}`;
  const add = (key, node) => used.has(key) || used.set(key, where(node));
  // A line under an "i18n-ignore" comment holds text that is not for translating.
  const lines = source.split("\n");
  const flag = (value, node) => lines[node.loc.start.line - 2]?.includes("i18n-ignore") || loose.push(`${where(node)}  ${JSON.stringify(value.trim())}`);

  (function walk(node, inside) {
    if (!node || typeof node.type !== "string") return;
    let translated = inside;

    if (node.type === "CallExpression") {
      const { callee } = node;
      const name = callee.type === "Identifier" ? callee.name : null;
      const direct = callee.type === "CallExpression" && callee.callee.name === "translator";
      if (name === "t" || name === "msg" || direct) {
        literals(node.arguments[0]).forEach((key) => add(key, node));
        translated = true;
      }
      if (callee.type === "MemberExpression" && callee.object.name === "t" && callee.property.name === "n") {
        const [one, other] = [literal(node.arguments[1]), literal(node.arguments[2])];
        if (one !== null && other !== null) {
          add(other, node);
          plurals.add(other);
        }
        translated = true;
      }
      if (name && SETTERS.test(name)) literals(node.arguments[0]).filter(sentence).forEach((v) => flag(v, node));
    }

    if (!translated) {
      if (node.type === "JSXText" && words(node.value)) flag(node.value, node);
      // In JSX, `name` groups radio buttons; as a property of an object it is often a heading.
      if (node.type === "JSXAttribute" && SHOWN.has(node.name.name) && node.name.name !== "name") {
        const value = node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value;
        literals(value).filter(words).forEach((v) => flag(v, node));
      }
      if (node.type === "ObjectProperty" && SHOWN.has(node.key.name ?? node.key.value)) literals(node.value).filter(sentence).forEach((v) => flag(v, node));
      if (node.type === "JSXExpressionContainer") literals(node.expression).filter(sentence).forEach((v) => flag(v, node));
      if (node.type === "TemplateLiteral" && node.expressions.length) {
        const fixed = node.quasis.map((q) => q.value.cooked).join(" ");
        // Class lists, paths and keys are templates too; a sentence has a capital or a spaced word.
        if (/(^|\s)[A-Z][a-z]+\s|[a-z] [a-z]+[.?!]/.test(fixed) && words(fixed)) flag(fixed, node);
      }
    }

    for (const key of Object.keys(node)) {
      if (key === "loc" || key.endsWith("Comments")) continue;
      for (const child of [].concat(node[key])) walk(child, translated);
    }
  })(tree.program, false);
}

// The dictionary is written for the Next bundler (no file extensions), so its parts are loaded one by one.
const dictionaryDir = join(root, "app", "lib", "i18n", "fr");
const french = {};
const problems = [];
for (const name of readdirSync(dictionaryDir).filter((n) => n !== "index.js" && n.endsWith(".js")).sort()) {
  const code = readFileSync(join(dictionaryDir, name), "utf8");
  const part = (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`)).default;
  for (const [key, value] of Object.entries(part)) {
    if (key in french && JSON.stringify(french[key]) !== JSON.stringify(value)) problems.push(`two translations for ${JSON.stringify(key)} (${name})`);
    french[key] = value;
  }
  // A key written twice in one file silently keeps the last one.
  const keys = parse(code, { sourceType: "module" }).program.body.at(-1).declaration.properties.map((p) => p.key.value ?? p.key.name);
  keys.filter((key, i) => keys.indexOf(key) !== i).forEach((key) => problems.push(`${name} has ${JSON.stringify(key)} twice`));
}

const places = (value) => [...new Set(String(value).match(/\{\w+\}/g) || [])].sort().join(" ");
const withoutCount = (value) => places(value).split(" ").filter((place) => place !== "{count}").join(" ");
const missing = [];
for (const [key, where] of used) {
  const value = french[key];
  if (value === undefined) {
    if (words(key)) missing.push(`${where}  ${JSON.stringify(key)}${plurals.has(key) ? "  (plural)" : ""}`);
    continue;
  }
  if (plurals.has(key)) {
    if (!Array.isArray(value) || value.length !== 2) problems.push(`${JSON.stringify(key)} needs [singular, plural]`);
    // The singular may say "one" in words instead of {count}.
    else if (places(value[1]) !== places(key) || withoutCount(value[0]) !== withoutCount(key))
      problems.push(`placeholders differ: ${JSON.stringify(key)}`);
  } else if (typeof value !== "string" || places(value) !== places(key)) {
    problems.push(`placeholders differ: ${JSON.stringify(key)}`);
  }
}
for (const key of Object.keys(french)) if (!used.has(key)) problems.push(`not used any more: ${JSON.stringify(key)}`);

if (process.argv.includes("--list")) {
  console.log(missing.join("\n"));
  console.log(`\n${missing.length} without French, ${loose.length} outside the translator`);
  console.log(loose.join("\n"));
} else {
  if (missing.length) console.error(`No French for ${missing.length} lines:\n  ${missing.join("\n  ")}`);
  if (loose.length) console.error(`Words that do not go through the translator:\n  ${loose.join("\n  ")}`);
  if (problems.length) console.error(`Dictionary:\n  ${problems.join("\n  ")}`);
  if (missing.length || loose.length || problems.length) process.exit(1);
  console.log(`French is complete: ${used.size} lines.`);
}
