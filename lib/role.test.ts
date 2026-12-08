// Run: npm test   (node --test via tsx)
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeOf, otherRole, pickRole } from "./role";

test("pickRole: an account with both roles gets the one it chose, else its first", () => {
  assert.equal(pickRole(["designer", "client"], "client"), "client");
  assert.equal(pickRole(["designer", "client"], "designer"), "designer");
  assert.equal(pickRole(["designer", "client"], undefined), "designer");
  assert.equal(pickRole(["designer", "client"], "admin"), "designer");
});

test("pickRole: the cookie can't give an account a role it doesn't have", () => {
  assert.equal(pickRole(["client"], "designer"), "client");
  assert.equal(pickRole(["designer"], "client"), "designer");
  assert.equal(pickRole([], "designer"), null);
});

test("each role has its own home page", () => {
  assert.equal(homeOf(otherRole("designer")), "/home");
  assert.equal(homeOf(otherRole("client")), "/designer");
});
