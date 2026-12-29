/**
 * The URL path of a docs page, from its id in the `oss` collection.
 *
 * Usually `/docs/<id>`. A directory's own page (`cookbook/index`) is served at
 * the directory: the host answers `/docs/cookbook/index` with a 308 to
 * `/docs/cookbook`, so a link, a canonical or a sitemap entry in the first form
 * costs the reader a redirect.
 */
export function docsSlug(id: string): string {
  return id.replace(/\/index$/, "");
}

export function docsPath(id: string): string {
  return `/docs/${docsSlug(id)}`;
}
