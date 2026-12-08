// The ESP32 Hue bridge on this computer, reached over plain HTTP:
//   * USB:   `python3 tools/hue_usb.py serve` in firmware/daisy-bridge  -> http://127.0.0.1:8080
//   * Wi-Fi: the board itself                                          -> http://daisy-bridge.local
// Every call is listed in docs/demo/frontend-calls.md.
//
// HueLocalClient  one promise per Hue call, in the app's units (#RRGGBB, 0-100 %, seconds).
// LocalHueBridge  a Bridge for BridgeController: polls state, sends `ops` batches.
//
// Uses only fetch, so it runs in the browser and in Node (tests, scripts).
import { hexToHueSat, pctToBri, secondsToTransitionTime } from "../hue";
import { buildAllOffOps, buildAllOnOps } from "../scene";
import { normalizeStatePayload } from "./snapshot";
import type { Bridge, BridgeSnapshot, HueBody, HueOp } from "./types";

export const DEFAULT_LOCAL_BRIDGE_URL = "http://127.0.0.1:8080";
export const DEFAULT_LOCAL_USERNAME = "daisy-demo";
/** The firmware rejects bigger batches whole, so LocalHueBridge.send() splits them. */
export const MAX_OPS_PER_BATCH = 16;

export type LocalBridgeConfig = {
  /** e.g. "http://127.0.0.1:8080" (USB, via hue_usb.py serve) or "http://daisy-bridge.local". */
  baseUrl: string;
  /** Hue username; "daisy-demo" is always accepted. */
  username?: string;
  /** How often LocalHueBridge polls state (default 1000 ms; the controller wants one within 6 s). */
  pollMs?: number;
  /** Per-request timeout (default 4000 ms). */
  timeoutMs?: number;
  /** For tests: a fetch to use instead of the global one. */
  fetch?: typeof fetch;
};

/** NEXT_PUBLIC_LOCAL_BRIDGE_URL set → use the local bridge (it then takes priority over MQTT). */
export function localBridgeConfigFromEnv(): LocalBridgeConfig | null {
  const baseUrl = process.env.NEXT_PUBLIC_LOCAL_BRIDGE_URL;
  if (!baseUrl) return null;
  return { baseUrl, username: process.env.NEXT_PUBLIC_LOCAL_BRIDGE_USER || DEFAULT_LOCAL_USERNAME };
}

export function isLocalBridgeConfig(config: object): config is LocalBridgeConfig {
  return "baseUrl" in config;
}

// ---- Reply shapes ------------------------------------------------------------------------

export type HueErrorEntry = { type: number; address: string; description: string };

/** `GET /api/config`; the `ipaddress`, `linkbutton` and `daisybridgeid` fields need a username. */
export type BridgeConfig = {
  name: string;
  bridgeid: string;
  mac: string;
  modelid: string;
  apiversion: string;
  swversion: string;
  ipaddress?: string;
  linkbutton?: boolean;
  daisybridgeid?: string;
};

export type HueLight = {
  name: string;
  type: "Extended color light" | "Dimmable light" | string;
  modelid: string;
  manufacturername: string;
  uniqueid: string;
  state: { on: boolean; bri: number; hue?: number; sat?: number; colormode?: string; alert: string; reachable: boolean };
};

/** What a light should do, in the app's units. Leave a field out to keep it as is. */
export type LightChange = {
  on?: boolean;
  /** "#RRGGBB"; ignored by white lights. */
  color?: string;
  /** 0-100 %. Above 0 also turns the light on (unless `on` says otherwise); 0 turns it off, like the scene editor. */
  brightness?: number;
  /** Fade time in seconds (0-600). Default: the bridge's 0.4 s. */
  seconds?: number;
};

export type BatchError = { path: string; description: string };
export type BatchResult = { ok: boolean; applied: number; errors: BatchError[] };

// ---- Errors -------------------------------------------------------------------------------

/** The bridge answered with Hue error entries (e.g. type 1 unauthorized, 101 link button not pressed). */
export class HueApiError extends Error {
  readonly errors: HueErrorEntry[];
  constructor(errors: HueErrorEntry[]) {
    super(errors.map((e) => e.description).join("; ") || "Hue API error");
    this.name = "HueApiError";
    this.errors = errors;
  }
  /** The first error's Hue type number. */
  get type() {
    return this.errors[0]?.type ?? 0;
  }
}

/** Nothing answered, or the USB proxy couldn't reach the board (Hue error 901). */
export class BridgeUnreachableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "BridgeUnreachableError";
  }
}

/** A /daisy/batch call that applied nothing or reported problems. */
export class BatchFailedError extends Error {
  readonly result: BatchResult;
  constructor(result: BatchResult) {
    super(result.errors.map((e) => (e.path ? `${e.path}: ${e.description}` : e.description)).join("; ") || "batch failed");
    this.name = "BatchFailedError";
    this.result = result;
  }
}

const hasError = (r: unknown): r is { error: HueErrorEntry } => !!r && typeof r === "object" && "error" in r;

/** Converts app units to a Hue body. */
export function lightChangeToBody({ on, color, brightness, seconds }: LightChange): HueBody {
  const body: HueBody = {};
  if (brightness !== undefined && brightness <= 0) {
    body.on = false;
  } else {
    if (on !== undefined) body.on = on;
    else if (brightness !== undefined) body.on = true;
    if (brightness !== undefined) body.bri = pctToBri(brightness);
    if (color !== undefined) Object.assign(body, hexToHueSat(color));
  }
  if (seconds !== undefined) body.transitiontime = secondsToTransitionTime(seconds);
  return body;
}

// ---- The list of calls --------------------------------------------------------------------

export class HueLocalClient {
  readonly baseUrl: string;
  readonly username: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: LocalBridgeConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.username = config.username || DEFAULT_LOCAL_USERNAME;
    this.timeoutMs = config.timeoutMs ?? 4000;
    this.fetchImpl = config.fetch ?? ((...args) => fetch(...args));
  }

  /** The same bridge with another username (e.g. one returned by pair()). */
  withUsername(username: string) {
    return new HueLocalClient({ baseUrl: this.baseUrl, username, timeoutMs: this.timeoutMs, fetch: this.fetchImpl });
  }

  // -- bridge --

  /** GET /api/config: name, bridgeid, versions. Needs no username. */
  getConfig(): Promise<BridgeConfig> {
    return this.request("GET", "/api/config");
  }

  /** GET /api/<u>/config: getConfig() plus ipaddress, linkbutton, daisybridgeid. */
  getBridgeInfo(): Promise<BridgeConfig> {
    return this.request("GET", this.userPath("/config"));
  }

  /** True if the bridge answers within `timeoutMs` (default 1500). Never throws. */
  async isReachable(timeoutMs = 1500): Promise<boolean> {
    try {
      await this.request("GET", "/api/config", undefined, timeoutMs);
      return true;
    } catch {
      return false;
    }
  }

  // -- reading lights --

  /** GET /api/<u>/lights: every light keyed by id ("1".."5"). */
  getLights(): Promise<Record<string, HueLight>> {
    return this.request("GET", this.userPath("/lights"));
  }

  /** GET /api/<u>/lights/<id>. */
  getLight(id: string | number): Promise<HueLight> {
    return this.request("GET", this.userPath(`/lights/${id}`));
  }

  /** GET /api/<u>/daisy/state: every light's state, fade target and time left, as a BridgeSnapshot. */
  async getSnapshot(): Promise<BridgeSnapshot> {
    const payload = await this.request<Parameters<typeof normalizeStatePayload>[0]>("GET", this.userPath("/daisy/state"));
    return normalizeStatePayload(payload, Date.now());
  }

  // -- changing lights (app units) --

  /** Changes one light: setLight(1, { color: "#FF8800", brightness: 60, seconds: 2 }). */
  setLight(id: string | number, change: LightChange) {
    return this.setLightState(id, lightChangeToBody(change));
  }

  /** Changes every light at once (group 0). */
  setAllLights(change: LightChange) {
    return this.setGroupAction(lightChangeToBody(change));
  }

  turnOn(id: string | number, seconds?: number) {
    return this.setLight(id, { on: true, seconds });
  }

  turnOff(id: string | number, seconds?: number) {
    return this.setLight(id, { on: false, seconds });
  }

  /** The Default Scene "All On": full brightness, near-white. */
  allOn(seconds = 0) {
    return this.sendBatch(buildAllOnOps(seconds));
  }

  /** The Default Scene "All Off". */
  allOff(seconds = 0) {
    return this.sendBatch(buildAllOffOps(seconds));
  }

  /** "Blink this bulb": one blink, or 15 s of blinking with `long`. */
  blink(id: string | number, long = false) {
    return this.setLightState(id, { alert: long ? "lselect" : "select" });
  }

  // -- changing lights (raw Hue) --

  /** PUT /api/<u>/lights/<id>/state with a raw Hue body. Returns the success entries as a map. */
  setLightState(id: string | number, body: HueBody): Promise<Record<string, unknown>> {
    return this.put(this.userPath(`/lights/${id}/state`), body);
  }

  /** PUT /api/<u>/groups/0/action with a raw Hue body. */
  setGroupAction(body: HueBody): Promise<Record<string, unknown>> {
    return this.put(this.userPath("/groups/0/action"), body);
  }

  /**
   * PUT /api/<u>/daisy/batch: applies up to 16 ops at one instant (a scene activation),
   * the same `ops` the MQTT relay takes. Throws BatchFailedError if anything was rejected.
   */
  async sendBatch(ops: HueOp[]): Promise<BatchResult> {
    const result = await this.request<BatchResult>("PUT", this.userPath("/daisy/batch"), { ops });
    if (!result.ok) throw new BatchFailedError(result);
    return result;
  }

  // -- pairing --

  /** Virtual link-button press: opens the 30 s pairing window. Works over USB only. */
  pressLinkButton() {
    return this.put(this.userPath("/config"), { linkbutton: true });
  }

  /**
   * POST /api: returns a new username. Needs the link button (real or pressLinkButton())
   * within the last 30 s, else throws HueApiError with type 101.
   */
  async pair(appName = "daisy", deviceName = "web"): Promise<string> {
    const reply = await this.request<{ success: { username: string } }[]>("POST", "/api", {
      devicetype: `${appName}#${deviceName}`.slice(0, 40),
    });
    const username = reply[0]?.success?.username;
    if (!username) throw new HueApiError([{ type: 0, address: "/api", description: "no username in the reply" }]);
    return username;
  }

  // -- plumbing --

  private userPath(resource: string) {
    return `/api/${encodeURIComponent(this.username)}${resource}`;
  }

  private async put(path: string, body: object): Promise<Record<string, unknown>> {
    const reply = await this.request<{ success?: Record<string, unknown> }[]>("PUT", path, body);
    const out: Record<string, unknown> = {};
    for (const r of reply) Object.assign(out, r.success);
    return out;
  }

  /** One HTTP call. Hue error entries throw HueApiError; transport failures throw BridgeUnreachableError. */
  private async request<T>(method: string, path: string, body?: unknown, timeoutMs = this.timeoutMs): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.baseUrl + path, {
        method,
        // From a page on another origin this triggers a CORS preflight; both hue_usb.py
        // serve and the firmware answer it (Access-Control-Allow-*: *).
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (e) {
      throw new BridgeUnreachableError(`No answer from the bridge at ${this.baseUrl}`, { cause: e });
    }
    let data: unknown;
    try {
      data = await res.json();
    } catch (e) {
      throw new BridgeUnreachableError(`The bridge at ${this.baseUrl} sent HTTP ${res.status} without JSON`, { cause: e });
    }
    // Hue replies are arrays of {success} / {error}. Any error entry fails the call, even
    // if other fields of the same PUT were applied (HueApiError.errors says which).
    const errors = Array.isArray(data) ? data.filter(hasError).map((r) => r.error) : [];
    // 901 = hue_usb.py serve is up but the board didn't answer.
    if (errors[0]?.type === 901) throw new BridgeUnreachableError(errors[0].description);
    if (errors.length) throw new HueApiError(errors);
    if (!res.ok) throw new BridgeUnreachableError(`The bridge at ${this.baseUrl} sent HTTP ${res.status}`);
    return data as T;
  }
}

// ---- Bridge for BridgeController -----------------------------------------------------------

/**
 * Polls GET /daisy/state and emits it like an MQTT `state` heartbeat, so BridgeController's
 * live/simulated rules apply unchanged. send() uses /daisy/batch, so a scene still fades in
 * all at once.
 */
export class LocalHueBridge implements Bridge {
  readonly kind = "local" as const;
  readonly client: HueLocalClient;
  connected = false;
  private pollMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private polling = false;
  /** A poll was asked for while one was in flight (e.g. by send()): run another right after. */
  private pollAgain = false;
  private warnedUnauthorized = false;
  private snapshotListeners = new Set<(s: BridgeSnapshot, meta: { retained: boolean }) => void>();
  private statusListeners = new Set<(status: string) => void>();

  constructor(config: LocalBridgeConfig) {
    this.client = new HueLocalClient(config);
    this.pollMs = config.pollMs ?? 1000;
    void this.poll();
  }

  private async poll() {
    if (this.closed) return;
    if (this.polling) {
      // The in-flight poll may have read state from before a send(); poll again after it.
      this.pollAgain = true;
      return;
    }
    this.polling = true;
    this.pollAgain = false;
    try {
      const snap = await this.client.getSnapshot();
      if (this.closed) return;
      if (!this.connected) for (const cb of this.statusListeners) cb("online");
      this.connected = true;
      for (const cb of this.snapshotListeners) cb(snap, { retained: false });
    } catch (e) {
      // No "offline" status here: one slow poll shouldn't flip the app to the simulator.
      // The controller's 6 s heartbeat gap decides, the same as for MQTT.
      this.connected = false;
      if (e instanceof HueApiError && e.type === 1 && !this.warnedUnauthorized) {
        this.warnedUnauthorized = true;
        console.error(
          `[local bridge] the bridge rejects username "${this.client.username}". ` +
            "Set NEXT_PUBLIC_LOCAL_BRIDGE_USER to the firmware's DEMO_USERNAME.",
        );
      }
    } finally {
      this.polling = false;
      if (!this.closed) {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.poll(), this.pollAgain ? 0 : this.pollMs);
      }
    }
  }

  /**
   * Throws BridgeUnreachableError when the bridge can't be reached, or HueApiError when it
   * refuses the request as a whole (e.g. type 1: wrong username). The controller then falls
   * back to the simulator. Ops the bridge rejects one by one are logged and skipped, like
   * MQTT `ack` errors. More than 16 ops go out as several batches, which don't start at the
   * same instant.
   */
  async send(ops: HueOp[]) {
    for (let i = 0; i < ops.length; i += MAX_OPS_PER_BATCH) {
      try {
        await this.client.sendBatch(ops.slice(i, i + MAX_OPS_PER_BATCH));
      } catch (e) {
        if (!(e instanceof BatchFailedError)) throw e;
        console.warn("[local bridge] some ops were rejected:", e.message);
      }
    }
    // Show the new targets right away instead of waiting for the next poll.
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    void this.poll();
  }

  onSnapshot(cb: (s: BridgeSnapshot, meta: { retained: boolean }) => void) {
    this.snapshotListeners.add(cb);
    return () => void this.snapshotListeners.delete(cb);
  }

  /** "online" when state starts arriving. Never "offline": a stopped heartbeat says that. */
  onStatus(cb: (status: string) => void) {
    this.statusListeners.add(cb);
    return () => void this.statusListeners.delete(cb);
  }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.snapshotListeners.clear();
    this.statusListeners.clear();
  }
}
