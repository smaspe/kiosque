import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const SCRIPT = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

// The service worker with one open page. `server.etag` is the ETag that the server gives to
// every file, or null when there is no network. `messages` is what the page gets. `send` runs
// the listeners of an event and waits for their work.
const start = () => {
  const server = { etag: "one" };
  const messages = [];
  const listeners = [];
  const stored = new Map();
  const cache = {
    match: async (path) => stored.get(path),
    addAll: async (paths) => {
      if (!server.etag) throw new TypeError("no network");
      for (const path of paths) stored.set(path, new Response("", { headers: { etag: server.etag } }));
    },
  };
  runInNewContext(SCRIPT, {
    URL,
    Date,
    caches: { open: async () => cache },
    self: {
      addEventListener: (type, listener) => listeners.push([type, listener]),
      skipWaiting() {},
      clients: { matchAll: async () => [{ postMessage: (message) => messages.push(message.kiosque) }] },
    },
  });
  const send = async (type, data) => {
    const work = [];
    for (const [name, listener] of listeners)
      if (name === type) listener({ data, waitUntil: (promise) => work.push(promise) });
    await Promise.all(work);
  };
  return { server, messages, send };
};

test("the first installation does not announce a new version", async () => {
  const { messages, send } = start();
  await send("install");
  assert.deepEqual(messages, []);
});

test("a look that finds the stored deploy does not announce a new version", async () => {
  const { messages, send } = start();
  await send("install");
  await send("message", { kiosque: "look" });
  assert.deepEqual(messages, []);
});

test("a look that finds another deploy announces it to the page", async () => {
  const { server, messages, send } = start();
  await send("install");
  server.etag = "two";
  await send("message", { kiosque: "look" });
  assert.deepEqual(messages, ["renewed"]);
});

test("the installation of a new service worker announces another deploy", async () => {
  const { server, messages, send } = start();
  await send("install");
  server.etag = "two";
  await send("install");
  assert.deepEqual(messages, ["renewed"]);
});

test("a look without a network does not announce a new version", async () => {
  const { server, messages, send } = start();
  await send("install");
  server.etag = null;
  await send("message", { kiosque: "look" });
  assert.deepEqual(messages, []);
});
