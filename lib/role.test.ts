// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeOf, otherRole, parseRole } from "./role";

test("parseRole: only the two known roles", () => {
  assert.equal(parseRole("client"), "client");
  assert.equal(parseRole("designer"), "designer");
  assert.equal(parseRole("admin"), null);
  assert.equal(parseRole(undefined), null);
  assert.equal(parseRole(null), null);
});

test("each role has its own home page", () => {
  assert.equal(homeOf(otherRole("designer")), "/home");
  assert.equal(homeOf(otherRole("client")), "/designer");
});
