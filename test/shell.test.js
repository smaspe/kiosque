import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const PUBLIC = new URL("../public/", import.meta.url);

// The files under public/ that a load of the page does not read:
// - sw.js: the browser requests the service worker itself, and that request does not pass
//   through the service worker;
// - _headers: Cloudflare reads it and does not serve it, and a service worker does not install
//   when the request for one file of its list fails;
// - icon-512.png: the browser requests it only when the user installs the app;
// - a licence file in vendor/: it is for a person who reads the folder.
const notOfThePage = (path) =>
  ["/sw.js", "/_headers", "/icon-512.png"].includes(path) || /\.(LICENSE|OFL)\b/.test(path);

// The path of each file under public/ that a load of the page reads, as the page requests it.
// The path of index.html is `/`.
const filesOfPage = () =>
  readdirSync(PUBLIC, { recursive: true })
    .filter((name) => statSync(new URL(name, PUBLIC)).isFile())
    .map((name) => (name === "index.html" ? "/" : `/${name}`))
    .filter((path) => !notOfThePage(path))
    .sort();

// A service worker script does not have an export, so the list is read from its text.
const filesOfShell = () => {
  const [, list] = /const FILES = \[([^\]]*)\]/.exec(
    readFileSync(new URL("sw.js", PUBLIC), "utf8"),
  );
  return [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1]).sort();
};

const page = filesOfPage();
const shell = filesOfShell();

test("each file of the page under public/ is in the list of the service worker", () => {
  assert.deepEqual(
    page.filter((path) => !shell.includes(path)),
    [],
  );
});

test("each file in the list of the service worker is a file of the page under public/", () => {
  assert.deepEqual(
    shell.filter((path) => !page.includes(path)),
    [],
  );
});
