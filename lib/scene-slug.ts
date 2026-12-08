// Scene names as page addresses: "Evening Lounge" → /scenes/evening-lounge.

/** Lowercase words joined by hyphens, accents dropped. "scene" when the name has no letters or digits. */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .normalize("NFC");
  return slug || "scene";
}

/**
 * Each scene's slug, by sceneId. Scene names are unique per designer only, so a client can have two
 * that make the same slug; those get their id on the end.
 */
export function sceneSlugs(scenes: readonly { sceneId: number; name: string }[]): Map<number, string> {
  const base = new Map(scenes.map((s) => [s.sceneId, slugify(s.name)]));
  const count = new Map<string, number>();
  for (const slug of base.values()) count.set(slug, (count.get(slug) ?? 0) + 1);
  // Unshared slugs are settled first, so an id suffix can't take one of them.
  const taken = new Set([...base.values()].filter((slug) => count.get(slug) === 1));
  return new Map(
    [...base].map(([id, slug]) => {
      if (count.get(slug) === 1) return [id, slug];
      let unique = `${slug}-${id}`;
      while (taken.has(unique)) unique += `-${id}`;
      taken.add(unique);
      return [id, unique];
    }),
  );
}
