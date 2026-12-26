// The backup file: the data of the app as a JSON text, and that text as data again. The file
// does not contain a database id: a category is its name, and a feed is its address.
//
//   {
//     kiosque: "backup",
//     version: 1,
//     exportedAt,                 the time of the export, as an ISO 8601 text
//     settings: { theme,          "light", "dark", or null to follow the system
//                 colours },      the name of a colour set, or null for the first set
//     categories: [name],
//     feeds: [{ address, title, link, logo, category, position }],
//     articles: [{ feed, feedTitle, itemId, title, link, date, image, read, saved,
//                  fetchedAt, html, fullHtml }]
//   }
//
// The `category` of a feed is the name of its category, or null. Its `position` is that of db.js:
// null, or not in the file, for a feed that the user did not place. The `feed` of an article is
// the address of its feed, or null for a saved article whose feed is removed. The file contains
// each article that is read or saved. It does not contain an unread article that is not saved:
// a fetch run brings that article again. Only a saved article has `html` and `fullHtml`. An
// image is an address in a record or in a text: the file does not contain the data of an image.

import { cleanStoredHtml, imagesOf, storedImage, webLink } from "./extract.js";

// `data` is the result of `readBackup` of db.js.
export const writeBackup = (
  { categories, feeds, articles, bodies },
  { theme, colours, exportedAt },
) => {
  const names = new Map(categories.map(({ id, name }) => [id, name]));
  const addresses = new Map(feeds.map(({ id, address }) => [id, address]));
  const texts = new Map(bodies.map((body) => [body.id, body]));
  return JSON.stringify({
    kiosque: "backup",
    version: 1,
    exportedAt: new Date(exportedAt).toISOString(),
    settings: { theme, colours },
    categories: categories.map((category) => category.name),
    feeds: feeds.map(({ address, title, link, logo, categoryId, position }) => ({
      address,
      title,
      link,
      logo,
      category: names.get(categoryId) ?? null,
      position,
    })),
    articles: articles
      .filter((article) => article.read || article.saved)
      .map(({ id, feedId, ...article }) => {
        const record = { feed: addresses.get(feedId) ?? null, ...article };
        if (!article.saved) return record;
        const { html, fullHtml } = texts.get(id);
        return { ...record, html, fullHtml };
      }),
  });
};

// An article of a backup file, safe to show. Another person can write a backup file, so its
// link, its texts and its thumbnail get the same treatment as those of another site.
const safe = (article) => {
  const result = { ...article, link: webLink(article.link) };
  if (article.image) result.image = storedImage(article.image);
  if (article.html) result.html = cleanStoredHtml(article.html);
  if (article.fullHtml) result.fullHtml = cleanStoredHtml(article.fullHtml);
  return result;
};

// The content of a backup file. A text that is not a Kiosque backup of version 1 gives null.
export const parseBackup = (text) => {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    return null;
  }
  if (backup?.kiosque !== "backup" || backup.version !== 1) return null;
  return { ...backup, articles: backup.articles.map(safe) };
};

// The addresses of the images of the saved articles of a backup, once each: the thumbnail of
// an article, and each image of its text.
export const savedImages = ({ articles }) => imagesOf(articles.filter((article) => article.saved));
