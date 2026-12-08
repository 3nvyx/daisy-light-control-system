import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneSlugs, slugify } from "./scene-slug";

test("scene names become readable slugs", () => {
  assert.equal(slugify("Evening Lounge"), "evening-lounge");
  assert.equal(slugify("  Café & Bar!  "), "cafe-bar");
  assert.equal(slugify("Mom’s Room"), "moms-room");
  assert.equal(slugify("客廳"), "客廳");
  assert.equal(slugify("✨"), "scene");
});

test("scenes that share a slug get their id, and every slug is unique", () => {
  const slugs = sceneSlugs([
    { sceneId: 5, name: "Dinner" },
    { sceneId: 8, name: "dinner!" },
    { sceneId: 9, name: "Dinner 5" },
    { sceneId: 3, name: "Focus" },
  ]);
  assert.equal(slugs.get(8), "dinner-8");
  assert.equal(slugs.get(9), "dinner-5");
  assert.equal(slugs.get(5), "dinner-5-5");
  assert.equal(slugs.get(3), "focus");
  assert.equal(new Set(slugs.values()).size, 4);
});
