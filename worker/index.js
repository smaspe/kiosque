// The relay. A page cannot read the answer of another site, so the page asks this Worker, and
// the Worker requests the address.
//
// wrangler.jsonc runs the Worker first only for /api/*. A request for a static file does not
// reach this code. A request for a path without a file does, and it gets a 404.

const refuse = (status) => new Response(null, { status });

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
    // content type is the only header that passes: a `Set-Cookie` of the remote site must not
    // become a cookie of this site.
    //
    // A link in an article can point to this route, and a reader who follows it opens the
    // remote page at an address of this site. `sandbox` makes the browser open that page
    // without scripts and without access to the data of this site.
    const headers = new Headers({ "content-security-policy": "sandbox" });
    const type = response.headers.get("content-type");
    if (type) headers.set("content-type", type);
    return new Response(response.body, { status: response.status, headers });
  },
};
