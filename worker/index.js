// The relay. A page cannot read the answer of another site, so the page asks this Worker, and
// the Worker requests the address.
//
// wrangler.jsonc runs the Worker first only for /api/*. A request for a static file does not
// reach this code. A request for a path without a file does, and it gets a 404.
//
// The cache of Cloudflare in front of this Worker and the cache of the browser both read the
// `Cache-Control` of an answer. A stored answer goes to a later request without a run of this
// code.

// The cache does not compare `Sec-Fetch-Site`, so a stored 403 can go to the app's own page.
const refuse = (status) =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

// The `Cache-Control` of an answer: the one of the remote site when it allows a shared cache to
// store the answer for the minimum time or more, and the minimum time in every other case. The
// minimum is 1 hour for a page, because an article changes rarely, and 5 minutes for a feed or
// an image. The remote site does not get any cookie, so its answer is not about one reader,
// also with `private`.
const cacheControl = (remote, type) => {
  const minimum = /^text\/html/i.test(type) ? 3600 : 300;
  const [, seconds] = /s-maxage=(\d+)/i.exec(remote) ?? /max-age=(\d+)/i.exec(remote) ?? [];
  return seconds >= minimum ? remote : `public, max-age=${minimum}`;
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/fetch") return refuse(404);
    if (request.method !== "GET") return refuse(405);

    // A relay that answers everyone is a free proxy. The browser sets `Sec-Fetch-Site`, and a
    // page cannot change it. The value is `same-origin` only when a page of this site asks.
    // So the check stops the pages of other sites. It does not stop a program that is not a
    // browser: such a program can send the header itself.
    if (request.headers.get("sec-fetch-site") !== "same-origin") return refuse(403);

    // The relay requests web addresses only.
    const address = url.searchParams.get("url");
    if (!URL.canParse(address) || !["http:", "https:"].includes(new URL(address).protocol))
      return refuse(400);

    // Some sites refuse a request without a `User-Agent`, so the remote site gets the one of
    // the reader's browser. It does not get any other header: a cookie of this site is not
    // for another site.
    let response;
    try {
      response = await fetch(address, {
        headers: { "user-agent": request.headers.get("user-agent") },
      });
    } catch {
      return refuse(502);
    }

    // The body is a stream of bytes, so a feed, a page and an image each pass unchanged. The
    // content type and the cache control are the only headers that pass: a `Set-Cookie` of the
    // remote site must not become a cookie of this site.
    //
    // An error is not stored, so the next request can get the answer.
    //
    // A link in an article can point to this route, and a reader who follows it opens the
    // remote page at an address of this site. `sandbox` makes the browser open that page
    // without scripts and without access to the data of this site.
    const type = response.headers.get("content-type");
    const headers = new Headers({
      "content-security-policy": "sandbox",
      "cache-control": response.ok
        ? cacheControl(response.headers.get("cache-control"), type)
        : "no-store",
    });
    if (type) headers.set("content-type", type);
    return new Response(response.body, { status: response.status, headers });
  },
};
