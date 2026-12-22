// The calls to the relay. The page cannot read the answer of another site, so it asks
// /api/fetch on its own site for each feed, article page and image.

// The address of the relay for one remote address. An `img` uses it as its `src`.
export const relayAddress = (address) => `/api/fetch?url=${encodeURIComponent(address)}`;

// The start of an address at the relay.
const RELAY = relayAddress("");

// The remote address of an address at the relay, or null for any other address.
export const remoteAddress = (address) =>
  address.startsWith(RELAY)
    ? new URLSearchParams(address.slice(address.indexOf("?"))).get("url")
    : null;
