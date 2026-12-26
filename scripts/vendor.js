// Puts the files of other projects in public/vendor/: Alpine and its Sort plugin, Readability,
// DOMPurify, the fonts, and the licence of each. The page loads these copies, so it does not
// load any file from another origin.
//
// The packages of Alpine and of its Sort plugin do not contain their licence, so this script
// does not write alpinejs.LICENSE.md, which is the licence of both.
//
//   npm run vendor

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const VENDOR = new URL("public/vendor/", ROOT);
const MODULES = new URL("node_modules/", ROOT);

// The version of an installed package. The name of a copy states it.
const versionOf = (name) =>
  JSON.parse(readFileSync(new URL(`${name}/package.json`, MODULES), "utf8")).version;

// The copies of files of node_modules/, as `name of the copy: file`. The file of DOMPurify is
// an ES module, and the page loads a module from a `.js` file. The file of the Sort plugin
// contains SortableJS.
const PACKAGES = {
  [`alpinejs-${versionOf("alpinejs")}.js`]: "alpinejs/dist/module.esm.min.js",
  [`alpinejs-sort-${versionOf("@alpinejs/sort")}.js`]: "@alpinejs/sort/dist/module.esm.min.js",
  "sortablejs.LICENSE": "sortablejs/LICENSE",
  "readability.LICENSE.md": "@mozilla/readability/LICENSE.md",
  [`dompurify-${versionOf("dompurify")}.js`]: "dompurify/dist/purify.es.mjs",
  "dompurify.LICENSE": "dompurify/LICENSE",
};

// The file of Readability is a script that defines `Readability` and does not export it. The
// page loads the copy as an ES module, so the copy has an export at its end.
const READABILITY_EXPORT =
  "\n// The line below is not part of the original file. It makes the file an ES module.\n" +
  "export { Readability };\n";

// The weights and the styles that kiosque.css uses.
const FONTS =
  "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Inter:wght@400;500;600&display=swap";

// Google answers with `woff2` variable files, one for each set of characters, to a browser
// that reads them. This header states such a browser.
const FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0";

// The sets of characters that the app contains.
const SUBSETS = ["latin", "latin-ext"];

const LICENCES = {
  "newsreader.OFL.txt":
    "https://raw.githubusercontent.com/google/fonts/main/ofl/newsreader/OFL.txt",
  "inter.OFL.txt": "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt",
};

const get = async (url, headers) => {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
};

const save = async (name, url) => {
  const response = await get(url);
  writeFileSync(new URL(name, VENDOR), Buffer.from(await response.arrayBuffer()));
};

mkdirSync(VENDOR, { recursive: true });

for (const [name, file] of Object.entries(PACKAGES))
  copyFileSync(new URL(file, MODULES), new URL(name, VENDOR));

writeFileSync(
  new URL(`readability-${versionOf("@mozilla/readability")}.js`, VENDOR),
  readFileSync(new URL("@mozilla/readability/Readability.js", MODULES), "utf8") +
    READABILITY_EXPORT,
);

// One rule of the answer of Google: `/* latin */ @font-face { … }`.
const RULE = /\/\* ([a-z-]+) \*\/\s*@font-face \{([^}]+)\}/g;
const valueOf = (rule, property) => new RegExp(`${property}: ([^;]+);`).exec(rule)[1];

// Google writes one rule for each weight. The rules of one variable file state the same
// address, and the file is downloaded once.
const files = new Map();
const css = await (await get(FONTS, { "user-agent": FIREFOX })).text();

for (const [, subset, rule] of css.matchAll(RULE)) {
  if (!SUBSETS.includes(subset)) continue;

  const url = /url\(([^)]+)\)/.exec(rule)[1];
  const family = valueOf(rule, "font-family").replaceAll("'", "").toLowerCase();
  const style = valueOf(rule, "font-style");
  const file = files.get(url) ?? {
    name: `${family}${style === "italic" ? "-italic" : ""}-${subset}.woff2`,
    style,
    weights: [],
    range: valueOf(rule, "unicode-range"),
  };

  file.weights.push(valueOf(rule, "font-weight"));
  files.set(url, file);
}

// The `@font-face` rules of kiosque.css are written by hand. Each line states what the rule
// of a file must contain.
for (const [url, { name, style, weights, range }] of files) {
  await save(name, url);
  console.log(`${name}\n  style ${style}, weights ${weights.join(" ")}\n  ${range}`);
}

for (const [name, url] of Object.entries(LICENCES)) await save(name, url);
