import assert from "node:assert/strict";

// A stub of the request that the page sends to the relay. `sites` gives the answer of each
// remote address: a text is the body of a 200 answer, a number is the status of an answer
// without a body, a `Response` is the answer, an error is a request that fails, and a function
// gives one of these when the request arrives. A remote address that `sites` does not contain
// gets 404. `requested` lists the remote addresses in the order of the requests.
export const stubRelay = (sites) => {
  const requested = [];
  const request = async (address) => {
    assert.ok(address.startsWith("/api/fetch?url="), address);
    const remote = decodeURIComponent(address.slice("/api/fetch?url=".length));
    requested.push(remote);
    const site = sites[remote] ?? 404;
    const answer = typeof site === "function" ? await site() : site;
    if (answer instanceof Error) throw answer;
    if (answer instanceof Response) return answer;
    return typeof answer === "number"
      ? new Response(null, { status: answer })
      : new Response(answer);
  };
  return { request, requested };
};

// The answer of a remote address that is an image, for `sites`.
export const image = () => new Response("image", { headers: { "content-type": "image/png" } });
