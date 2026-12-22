// A fetch run: the app reads each feed, a new item becomes an article, and a new article gets
// its full text and its images. The module does not know the page. Each function receives
// `request`, which requests an address of the app's own site and gives the answer, and
// `storage`, which has the functions `readAll`, `addItems`, `removeExpired`, `setFullText` and
// `setFeedFetched` of db.js without their first argument. Each remote address is requested at
// the relay.

import { readFeed, siteIcon, textAt } from "./discover.js";
import { cleanHtml, extractArticle, webLink } from "./extract.js";
import { relayAddress } from "./relay.js";

// The number of articles that a run handles at the same time: it has at most this number of
// article pages in flight.
const ARTICLES_AT_ONCE = 4;

// The extraction of an article keeps the page busy. After each article, the page handles its
// events and paints before the next article starts.
const pause = () => new Promise((resolve) => setTimeout(resolve));

// A function that requests images, for one run. An address is the address of an image at the
// relay, and a value that is not an address is skipped. An address is requested once. The
// function waits for the whole answer and does not keep it. An image that fails is not an
// error.
const imageLoader = (request) => {
  const requested = new Set();
  return (addresses) =>
    Promise.all(
      addresses.map(async (address) => {
        if (!address || requested.has(address)) return;
        requested.add(address);
        try {
          await (await request(address)).arrayBuffer();
        } catch {}
      }),
    );
};

// The result states whether the article has its full text. An article keeps the text from the
// feed when its page does not answer or does not contain an article.
const storeFullText = async (article, request, storage, loadImages) => {
  const page = await textAt(article.link, request);
  const full = page && extractArticle(page, article.link);
  if (!full) return false;
  await storage.setFullText(article.id, full.html);
  await loadImages(full.images);
  return true;
};

// The full text of one stored article, with its images. The result states whether the article
// has its full text.
export const fetchFullText = (article, { request, storage }) =>
  storeFullText(article, request, storage, imageLoader(request));

// An item of a feed as the app stores it: its text is clean HTML, its link is a web address or
// null, and its thumbnail has its address at the relay. `images` are the images of the text. The
// stored article does not contain this list.
const storedItem = (item) => {
  const { html, images } = cleanHtml(item.html, item.link);
  return {
    ...item,
    link: webLink(item.link),
    html,
    image: item.image && relayAddress(item.image),
    images,
  };
};

// The items become articles, and each article that is added gets its images and its full text.
const addArticles = async (feed, items, request, storage, loadImages) => {
  const stored = items.map(storedItem);
  const textImages = new Map(stored.map((item) => [item.id, item.images]));
  const added = await storage.addItems(feed.id, stored, Date.now());
  const worker = async () => {
    for (let article = added.shift(); article; article = added.shift()) {
      await loadImages([article.image, ...textImages.get(article.itemId)]);
      await storeFullText(article, request, storage, loadImages);
      await pause();
    }
  };
  await Promise.all(Array.from({ length: ARTICLES_AT_ONCE }, worker));
};

// One run over these feeds, one feed after the other. A feed fails when its address does not
// answer with a feed, and the run goes on with the next feed. A request that does not reach the
// app's own site says nothing about the feed: the device is without a network, and the feed
// keeps its state. A feed that answers and that does not have a site link gets it from its
// answer. A feed that answers, that does not have a logo and that does not have any article
// gets the icon of its site as its logo. The site is the site link of the feed, else the link
// in its answer, else the address of the feed. The run requests the stored logo, unless it is
// the icon of this run: the search for an icon requests the image. An item that the feed
// already has as an article is skipped before any work. A feed that answers gets its cleanup
// before its new articles.
// `onProgress` gets `{ done, total }`, in feeds, at the start and after each feed. The result
// is `{ answered, offline }`. `answered` states whether at least one feed answered. `offline`
// states that the run has feeds and that no request for a feed reached the app's own site.
export const runFetch = async (feeds, { request, storage, onProgress }) => {
  const loadImages = imageLoader(request);
  const { articles } = await storage.readAll();
  let answered = false;
  let offline = feeds.length > 0;
  onProgress({ done: 0, total: feeds.length });
  for (const [index, feed] of feeds.entries()) {
    let reached = true;
    const read = await readFeed(feed.address, (address) =>
      request(address).catch((error) => {
        reached = false;
        throw error;
      }),
    );
    const known = new Set(
      articles.filter((article) => article.feedId === feed.id).map((article) => article.itemId),
    );
    const icon =
      read && !feed.logo && !known.size
        ? await siteIcon(feed.link ?? read.link ?? feed.address, request)
        : null;
    const stored =
      reached && (await storage.setFeedFetched(feed.id, read && { ...read, logo: icon }));
    if (reached) offline = false;
    if (read) {
      answered = true;
      await storage.removeExpired(
        feed.id,
        read.items.map((item) => item.id),
        Date.now(),
      );
      const items = read.items.filter((item) => !known.has(item.id));
      await loadImages([!icon && stored?.logo && relayAddress(stored.logo)]);
      await addArticles(feed, items, request, storage, loadImages);
    }
    onProgress({ done: index + 1, total: feeds.length });
  }
  return { answered, offline };
};
