// HueLocalClient / LocalHueBridge against a fake fetch that answers like the firmware.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BridgeController } from "./controller";
import {
  BatchFailedError,
  BridgeUnreachableError,
  HueApiError,
  HueLocalClient,
  LocalHueBridge,
  lightChangeToBody,
} from "./local";
import type { HueOp } from "./types";

type Call = { method: string; url: string; body: unknown };

/** A fetch that records calls and answers with `reply(call)` (a value, or a thrown error). */
function fakeFetch(reply: (call: Call) => unknown) {
  const calls: Call[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url: String(input), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const data = reply(call);
    const status = Array.isArray(data) && (data[0] as { error?: { type?: number } })?.error?.type === 901 ? 502 : 200;
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

const STATE = {
  bridgeId: "daisy-demo-01",
  uptimeMs: 1000,
  seq: 3,
  lights: {
    "1": {
      name: "Pendant L",
      type: "Extended color light",
      state: { on: true, bri: 100, hue: 0, sat: 254, reachable: true },
      target: { on: true, bri: 254, hue: 0, sat: 254 },
      fadeRemainingMs: 1500,
    },
  },
};

const client = (reply: (call: Call) => unknown) => {
  const f = fakeFetch(reply);
  return { c: new HueLocalClient({ baseUrl: "http://bridge.test/", fetch: f.fn }), calls: f.calls };
};

test("lightChangeToBody converts app units to Hue values", () => {
  assert.deepEqual(lightChangeToBody({ color: "#FF0000", brightness: 100, seconds: 2 }), {
    on: true,
    bri: 254,
    hue: 0,
    sat: 254,
    transitiontime: 20,
  });
  assert.deepEqual(lightChangeToBody({ on: true, brightness: 0 }), { on: false });
  assert.deepEqual(lightChangeToBody({ on: false, seconds: 0 }), { on: false, transitiontime: 0 });
  assert.deepEqual(lightChangeToBody({ on: false, brightness: 40 }), { on: false, bri: 102 });
  assert.deepEqual(lightChangeToBody({ color: "#0000FF" }), { hue: 43690, sat: 254 });
});

test("setLight sends a PUT to the light's state and returns the successes as a map", async () => {
  const { c, calls } = client(() => [{ success: { "/lights/2/state/on": true } }, { success: { "/lights/2/state/bri": 127 } }]);
  const out = await c.setLight(2, { on: true, brightness: 50 });
  assert.deepEqual(calls[0], { method: "PUT", url: "http://bridge.test/api/daisy-demo/lights/2/state", body: { on: true, bri: 127 } });
  assert.deepEqual(out, { "/lights/2/state/on": true, "/lights/2/state/bri": 127 });
});

test("reads go to the documented paths", async () => {
  const { c, calls } = client((call) => (call.url.endsWith("/daisy/state") ? STATE : {}));
  await c.getConfig();
  await c.getBridgeInfo();
  await c.getLights();
  await c.getLight("3");
  const snap = await c.getSnapshot();
  assert.deepEqual(
    calls.map((x) => x.url.replace("http://bridge.test", "")),
    ["/api/config", "/api/daisy-demo/config", "/api/daisy-demo/lights", "/api/daisy-demo/lights/3", "/api/daisy-demo/daisy/state"],
  );
  assert.equal(snap.seq, 3);
  assert.equal(snap.lights["1"].target.bri, 254);
  assert.equal(snap.lights["1"].fadeRemainingMs, 1500);
});

test("a Hue error entry throws HueApiError with its type", async () => {
  const { c } = client(() => [{ error: { type: 1, address: "/lights", description: "unauthorized user" } }]);
  await assert.rejects(c.getLights(), (e: unknown) => e instanceof HueApiError && e.type === 1 && /unauthorized/.test(e.message));
});

test("a PUT with one bad field still throws, listing every error", async () => {
  const { c } = client(() => [
    { success: { "/lights/1/state/on": true } },
    { error: { type: 7, address: "/lights/1/state/bri", description: "invalid value" } },
  ]);
  await assert.rejects(c.setLightState(1, { on: true, bri: 1 }), (e: unknown) => e instanceof HueApiError && e.errors.length === 1);
});

test("no answer or a 901 from the USB proxy throws BridgeUnreachableError", async () => {
  const down = new HueLocalClient({
    baseUrl: "http://bridge.test",
    fetch: (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch,
  });
  await assert.rejects(down.getLights(), BridgeUnreachableError);
  assert.equal(await down.isReachable(), false);

  const { c } = client(() => [{ error: { type: 901, address: "/api/x", description: "no reply over USB" } }]);
  await assert.rejects(c.getLights(), BridgeUnreachableError);
});

test("sendBatch posts ops and throws BatchFailedError when the bridge rejects some", async () => {
  const ops: HueOp[] = [{ path: "/lights/1/state", body: { on: true } }];
  const ok = client(() => ({ ok: true, applied: 1, errors: [] }));
  assert.deepEqual(await ok.c.sendBatch(ops), { ok: true, applied: 1, errors: [] });
  assert.deepEqual(ok.calls[0], { method: "PUT", url: "http://bridge.test/api/daisy-demo/daisy/batch", body: { ops } });

  const bad = client(() => ({ ok: false, applied: 0, errors: [{ path: "/lights/9/state", description: "unsupported path" }] }));
  await assert.rejects(bad.c.sendBatch(ops), (e: unknown) => e instanceof BatchFailedError && e.result.applied === 0);
});

test("allOn, allOff and blink use the scene builders and alert values", async () => {
  const { c, calls } = client((call) => (call.url.endsWith("/batch") ? { ok: true, applied: 1, errors: [] } : [{ success: {} }]));
  await c.allOn(2);
  await c.allOff();
  await c.blink(1, true);
  assert.deepEqual((calls[0].body as { ops: HueOp[] }).ops[0].path, "/groups/0/action");
  assert.equal((calls[0].body as { ops: HueOp[] }).ops[0].body.transitiontime, 20);
  assert.deepEqual((calls[1].body as { ops: HueOp[] }).ops[0].body, { on: false, transitiontime: 0 });
  assert.deepEqual(calls[2].body, { alert: "lselect" });
});

test("pair returns the new username; without the button it throws type 101", async () => {
  const ok = client(() => [{ success: { username: "abc123" } }]);
  assert.equal(await ok.c.pair("daisy", "test"), "abc123");
  assert.deepEqual(ok.calls[0].body, { devicetype: "daisy#test" });
  assert.equal(ok.c.withUsername("abc123").username, "abc123");

  const refused = client(() => [{ error: { type: 101, address: "", description: "link button not pressed" } }]);
  await assert.rejects(refused.c.pair(), (e: unknown) => e instanceof HueApiError && e.type === 101);
});

test("LocalHueBridge polls state, reports online, and splits big batches into 16s", async () => {
  const batches: number[] = [];
  const f = fakeFetch((call) => {
    if (call.url.endsWith("/batch")) {
      batches.push((call.body as { ops: unknown[] }).ops.length);
      return { ok: true, applied: 1, errors: [] };
    }
    return STATE;
  });
  const bridge = new LocalHueBridge({ baseUrl: "http://bridge.test", fetch: f.fn, pollMs: 10 });
  const status: string[] = [];
  bridge.onStatus((s) => status.push(s));
  const snap = await new Promise<number>((resolve) => bridge.onSnapshot((s, meta) => !meta.retained && resolve(s.seq)));
  assert.equal(snap, 3);
  assert.equal(bridge.connected, true);
  assert.deepEqual(status, ["online"]);

  const ops: HueOp[] = Array.from({ length: 20 }, () => ({ path: "/lights/1/state", body: { on: false } }));
  await bridge.send(ops);
  assert.deepEqual(batches, [16, 4]);
  bridge.close();
});

test("a send during an in-flight poll triggers a fresh poll afterwards", async () => {
  let release: (() => void) | null = null;
  let seq = 0;
  const f = fakeFetch((call) => {
    if (call.url.endsWith("/batch")) return { ok: true, applied: 1, errors: [] };
    return { ...STATE, seq: ++seq };
  });
  // Hold the first state request until after send() has finished.
  const slowFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/daisy/state") && seq === 0) await new Promise<void>((r) => (release = r));
    return f.fn(input, init);
  }) as typeof fetch;
  const bridge = new LocalHueBridge({ baseUrl: "http://bridge.test", fetch: slowFetch, pollMs: 60_000 });
  const seen: number[] = [];
  bridge.onSnapshot((s) => seen.push(s.seq));
  await bridge.send([{ path: "/lights/1/state", body: { on: true } }]);
  release!();
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(seen, [1, 2]); // the stale poll, then a fresh one, without waiting 60 s
  bridge.close();
});

test("LocalHueBridge.send swallows rejected ops but throws when the bridge is unreachable", async () => {
  const rejecting = new LocalHueBridge({
    baseUrl: "http://bridge.test",
    fetch: fakeFetch((call) => (call.url.endsWith("/batch") ? { ok: false, applied: 0, errors: [{ path: "", description: "x" }] } : STATE)).fn,
  });
  const warn = console.warn;
  console.warn = () => {};
  await rejecting.send([{ path: "/lights/1/state", body: { on: true } }]);
  console.warn = warn;
  rejecting.close();

  const down = new LocalHueBridge({
    baseUrl: "http://bridge.test",
    fetch: (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch,
  });
  await assert.rejects(down.send([{ path: "/lights/1/state", body: { on: true } }]), BridgeUnreachableError);
  down.close();
});

test("BridgeController goes live on a local bridge's heartbeats", async () => {
  const f = fakeFetch(() => STATE);
  const c = new BridgeController({ baseUrl: "http://bridge.test", fetch: f.fn, pollMs: 10 });
  assert.equal(c.getState().transport, "local");
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("never went live")), 2000);
    const check = () => {
      if (c.getState().mode === "live") {
        clearTimeout(timeout);
        resolve();
      }
    };
    c.subscribe(check);
    check();
  });
  assert.equal(c.getState().snapshot.lights["1"].name, "Pendant L");
  c.close();
});
