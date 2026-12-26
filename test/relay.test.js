import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../worker/index.js";
import { relayAddress, remoteAddress } from "../public/js/relay.js";

const FEED = "https://example.com/feed?format=rss&page=2";

// The headers that a browser sends when the app's own page asks.
const fromThePage = { "sec-fetch-site": "same-origin", "user-agent": "Firefox/140.0" };

// One request to the Worker. `fetch` is stubbed, so `remote` answers in place of the remote site.
const ask = (t, path, remote, init = { headers: fromThePage }) => {
  const stub = t.mock.method(globalThis, "fetch", remote);
  return { stub, answer: worker.fetch(new Request(`https://kiosque.test${path}`, init)) };
};

test("the body and the content type pass unchanged", async (t) => {
  // These bytes are not valid UTF-8, so a relay that decodes the body changes them.
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0xe9]);
  const { answer } = ask(
    t,
    relayAddress("https://example.com/logo.png"),
    async () => new Response(bytes, { headers: { "content-type": "image/png" } }),
  );
  const response = await answer;

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});

test("the content type and the cache control are the only headers of the remote site that pass", async (t) => {
  // The relay adds the `sandbox` policy itself.
  const { answer } = ask(
    t,
    relayAddress(FEED),
    async () =>
      new Response("<rss/>", {
        headers: {
          "content-type": "application/rss+xml; charset=ISO-8859-1",
          "set-cookie": "session=1",
          "cache-control": "max-age=600",
        },
      }),
  );
  const response = await answer;

  assert.deepEqual(
    [...response.headers],
    [
      ["cache-control", "max-age=600"],
      ["content-security-policy", "sandbox"],
      ["content-type", "application/rss+xml; charset=ISO-8859-1"],
    ],
  );
});

test("an answer can be stored for 5 minutes or more", async (t) => {
  const FIVE_MINUTES = "public, max-age=300";
  for (const [remote, relayed] of [
    [null, FIVE_MINUTES],
    ["public, max-age=15", FIVE_MINUTES],
    ["max-age=60, stale-if-error=864000, private", FIVE_MINUTES],
    ["no-cache, private", FIVE_MINUTES],
    ["no-store", FIVE_MINUTES],
    // A shared cache reads `s-maxage` before `max-age`.
    ["max-age=3600, s-maxage=0", FIVE_MINUTES],
    ["max-age=0, s-maxage=3600", "max-age=0, s-maxage=3600"],
    ["public, max-age=300", "public, max-age=300"],
    ["Max-Age=3600", "Max-Age=3600"],
  ]) {
    const headers = remote ? { "cache-control": remote } : {};
    const { answer } = ask(t, relayAddress(FEED), async () => new Response("<rss/>", { headers }));
    assert.equal((await answer).headers.get("cache-control"), relayed, String(remote));
  }
});

test("a page can be stored for 1 hour or more", async (t) => {
  for (const [remote, relayed] of [
    [null, "public, max-age=3600"],
    ["public, max-age=300", "public, max-age=3600"],
    ["public, max-age=7200", "public, max-age=7200"],
  ]) {
    const headers = { "content-type": "text/html; charset=utf-8" };
    if (remote) headers["cache-control"] = remote;
    const { answer } = ask(t, relayAddress(FEED), async () => new Response("<p>", { headers }));
    assert.equal((await answer).headers.get("cache-control"), relayed, String(remote));
  }
});

test("no cache stores a refusal of the relay or an error of the remote site", async (t) => {
  const remoteError = async () =>
    new Response("gone", { status: 404, headers: { "cache-control": "max-age=600" } });
  const unreachable = async () => {
    throw new TypeError("fetch failed");
  };
  for (const [status, path, remote, headers] of [
    [404, relayAddress(FEED), remoteError, fromThePage],
    [502, relayAddress(FEED), unreachable, fromThePage],
    [403, relayAddress(FEED), remoteError, {}],
    [400, "/api/fetch", remoteError, fromThePage],
  ]) {
    const response = await ask(t, path, remote, { headers }).answer;
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store", String(status));
  }
});

test("a remote page that the reader opens from the relay cannot run a script", async (t) => {
  const { answer } = ask(
    t,
    relayAddress("https://example.com/article"),
    async () => new Response("<script>1</script>", { headers: { "content-type": "text/html" } }),
  );

  assert.equal((await answer).headers.get("content-security-policy"), "sandbox");
});

test("the status of the remote site passes", async (t) => {
  const { answer } = ask(
    t,
    relayAddress(FEED),
    async () => new Response("gone", { status: 404, headers: { "content-type": "text/plain" } }),
  );
  const response = await answer;

  assert.equal(response.status, 404);
  assert.equal(await response.text(), "gone");
});

test("the remote site gets the address and the user agent, and no other header", async (t) => {
  const { stub, answer } = ask(t, relayAddress(FEED), async () => new Response("<rss/>"), {
    headers: { ...fromThePage, cookie: "theme=dark", "accept-language": "fr" },
  });
  await answer;

  const sent = new Request(...stub.mock.calls[0].arguments);
  assert.equal(sent.url, FEED);
  assert.deepEqual([...sent.headers], [["user-agent", "Firefox/140.0"]]);
});

test("an address that is not http or https gets 400", async (t) => {
  for (const path of [
    "/api/fetch",
    "/api/fetch?url=",
    relayAddress("not an address"),
    relayAddress("/feed.xml"),
    relayAddress("file:///etc/passwd"),
    relayAddress("data:text/plain,hello"),
    relayAddress("ftp://example.com/feed.xml"),
    relayAddress("javascript:alert(1)"),
  ]) {
    const { stub, answer } = ask(t, path, async () => new Response("<rss/>"));
    assert.equal((await answer).status, 400, path);
    assert.equal(stub.mock.callCount(), 0, path);
  }
});

test("a request that does not come from the app's own page gets 403", async (t) => {
  for (const headers of [
    {},
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { "sec-fetch-site": "none" },
  ]) {
    const { stub, answer } = ask(t, relayAddress(FEED), async () => new Response("<rss/>"), {
      headers,
    });
    assert.equal((await answer).status, 403, JSON.stringify(headers));
    assert.equal(stub.mock.callCount(), 0, JSON.stringify(headers));
  }
});

test("a method other than GET gets 405", async (t) => {
  const { answer } = ask(t, relayAddress(FEED), async () => new Response("<rss/>"), {
    method: "POST",
    headers: fromThePage,
  });

  assert.equal((await answer).status, 405);
});

test("another path under /api/ gets 404", async (t) => {
  for (const path of ["/api/", "/api/other", "/api/fetch/more"]) {
    const { answer } = ask(t, path, async () => new Response("<rss/>"));
    assert.equal((await answer).status, 404, path);
  }
});

test("a remote site that cannot be reached gets 502", async (t) => {
  const { answer } = ask(t, relayAddress(FEED), async () => {
    throw new TypeError("fetch failed");
  });

  assert.equal((await answer).status, 502);
});

test("the address of the relay contains the remote address as one parameter", () => {
  assert.equal(
    relayAddress(FEED),
    "/api/fetch?url=https%3A%2F%2Fexample.com%2Ffeed%3Fformat%3Drss%26page%3D2",
  );
});

test("an address at the relay gives its remote address, and another address gives null", () => {
  assert.equal(remoteAddress(relayAddress(FEED)), FEED);
  assert.equal(remoteAddress(FEED), null);
  assert.equal(remoteAddress("/icon.svg"), null);
});
