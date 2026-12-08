#!/usr/bin/env python3
"""Talk to the Daisy ESP32 Hue bridge over the USB cable (no Wi-Fi needed).

The firmware answers Hue v1 API requests sent as "@hue {...}" lines on its USB
serial port (protocol: src/serial_api.h). This tool gives you three ways in:

  serve   Run a real Hue v1 REST API on http://127.0.0.1:8080 that forwards
          every request down the cable. curl, scripts and Hue libraries work
          unchanged:  curl http://127.0.0.1:8080/api/daisy-demo/lights
  call    Send one request and print the reply:
            hue_usb.py call GET /lights
            hue_usb.py call PUT /lights/1/state '{"on":true,"hue":0,"sat":254}'
          A path without /api/... is sent as /api/daisy-demo/<path>.
  demo    Run a scripted tour (scene, blink, pairing, all off) that checks every
          reply. Exits non-zero if any check fails, so it doubles as a test.

The serial port is found automatically (--port to choose). Only one program can
hold the port: stop this tool before `pio run -t upload` or `pio device monitor`.

On macOS, opening the port reboots the ESP32 (the USB chip pulses its reset
line), which also resets the lights. So `call` and `demo` go through a running
`serve` on 127.0.0.1:8080 when there is one, and only open the port themselves
when there isn't (or with --direct).

Needs pyserial. If your python3 doesn't have it, the script re-runs itself with
PlatformIO's Python (~/.platformio/penv/bin/python), which does.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import queue
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import serial  # pyserial
except ImportError:
    pio_python = os.path.expanduser("~/.platformio/penv/bin/python")
    if os.path.exists(pio_python) and os.path.realpath(sys.executable) != os.path.realpath(pio_python):
        os.execv(pio_python, [pio_python, *sys.argv])
    sys.exit("pyserial is missing: run `pip install pyserial` or use ~/.platformio/penv/bin/python")

PREFIX = "@hue "
DEMO_USER = "daisy-demo"  # DEMO_USERNAME in secrets.h; change with --user
MAX_BODY = 4096           # same limit as the firmware's HTTP API
MAX_SERIAL_LINE = 8704    # MAX_LINE in src/serial_api.cpp (without the newline)
BAUD = 115200
PORT_PATTERNS = [
    "/dev/cu.usbserial-*", "/dev/cu.SLAB_USBtoUART*", "/dev/cu.wchusbserial*",
    "/dev/cu.usbmodem*", "/dev/ttyUSB*", "/dev/ttyACM*",
]


class BridgeError(Exception):
    pass


def find_port() -> str:
    for pattern in PORT_PATTERNS:
        found = sorted(glob.glob(pattern))
        if found:
            return found[0]
    raise BridgeError("no ESP32 serial port found; plug it in or pass --port /dev/cu.xxx")


def api_path(path: str) -> str:
    """'/lights' -> '/api/daisy-demo/lights'; '/api/...' is left alone."""
    if not path.startswith("/"):
        path = "/" + path
    if path == "/api" or path.startswith("/api/"):
        return path
    return f"/api/{DEMO_USER}{path}"


class HueUsb:
    """One open serial connection. request() is safe to call from many threads."""

    def __init__(self, port: str, show_logs: bool = False):
        self.port = port
        self.show_logs = show_logs
        self.ser: serial.Serial | None = None
        self.write_lock = threading.Lock()
        self.pending: dict[int, queue.Queue] = {}
        self.pending_lock = threading.Lock()
        self.next_id = 1
        self.connected = threading.Event()
        self.closing = False
        self.reader = threading.Thread(target=self._read_loop, daemon=True)

    # ---- connection -----------------------------------------------------------

    def _open(self) -> None:
        ser = serial.Serial()
        ser.port = self.port
        ser.baudrate = BAUD
        ser.timeout = 0.5
        # The DevKit's auto-reset circuit uses DTR/RTS: keep both released so
        # opening the port doesn't reboot the board.
        ser.dtr = False
        ser.rts = False
        ser.open()
        self.ser = ser

    def start(self, wait_s: float = 10.0) -> dict:
        """Opens the port and waits until the bridge answers. Returns /api/config."""
        try:
            self._open()
        except serial.SerialException as e:
            raise BridgeError(f"can't open {self.port}: {e} (is pio monitor/upload using it?)") from e
        self.connected.set()
        self.reader.start()
        deadline = time.monotonic() + wait_s
        last_err: Exception | None = None
        while time.monotonic() < deadline:
            try:
                return self.request("GET", "/api/config", timeout=1.0)
            except BridgeError as e:  # still booting, or the port was just opened
                last_err = e
        raise BridgeError(
            f"no reply from the bridge on {self.port} within {wait_s:.0f} s. Is the USB-API "
            f"firmware flashed? (pio run -t upload)  Last error: {last_err}")

    def close(self) -> None:
        self.closing = True
        if self.ser:
            try:
                self.ser.close()
            except Exception:
                pass

    def _read_loop(self) -> None:
        while not self.closing:
            if not self.connected.is_set():
                self._reconnect()
                continue
            try:
                raw = self.ser.readline()
            except (serial.SerialException, OSError, TypeError):
                if self.closing:
                    return
                self.connected.clear()
                self._fail_pending("USB connection lost")
                print(f"[usb] lost {self.port}, waiting for it to come back ...", file=sys.stderr)
                continue
            if not raw:
                continue
            text = raw.decode("utf-8", "replace").rstrip("\r\n")
            if text.startswith(PREFIX):
                self._handle_reply(text[len(PREFIX):])
            elif self.show_logs and text.strip():
                print(f"[board] {text}", file=sys.stderr)

    def _reconnect(self) -> None:
        time.sleep(1.0)
        try:
            if self.ser:
                self.ser.close()
            self._open()
            self.connected.set()
            print(f"[usb] reconnected to {self.port}", file=sys.stderr)
        except (serial.SerialException, OSError):
            pass

    def _handle_reply(self, payload: str) -> None:
        try:
            msg = json.loads(payload)
        except json.JSONDecodeError:
            return
        if not isinstance(msg, dict):
            return
        if msg.get("event") == "ready":
            print(f"[usb] bridge (re)booted, id {msg.get('bridgeid')}", file=sys.stderr)
            return
        rid = msg.get("id")
        with self.pending_lock:
            q = self.pending.pop(rid, None) if isinstance(rid, int) else None
        if q:
            q.put(msg)

    def _fail_pending(self, why: str) -> None:
        with self.pending_lock:
            waiting, self.pending = self.pending, {}
        for q in waiting.values():
            q.put({"error": why})

    # ---- requests -------------------------------------------------------------

    def request(self, method: str, path: str, body=None, timeout: float = 5.0):
        """Sends one Hue request. `body` may be a dict/list (sent as JSON) or a
        str (sent as the raw body, exactly like an HTTP body). Returns the Hue reply."""
        if not self.connected.is_set():
            raise BridgeError("not connected to the bridge")
        q: queue.Queue = queue.Queue(maxsize=1)
        with self.pending_lock:
            rid = self.next_id
            self.next_id += 1
            self.pending[rid] = q
        req = {"id": rid, "method": method.upper(), "path": path}
        if body is not None and body != "":
            req["body"] = body
        line = (PREFIX + json.dumps(req, separators=(",", ":")) + "\n").encode()
        if len(line) - 1 > MAX_SERIAL_LINE:
            with self.pending_lock:
                self.pending.pop(rid, None)
            raise BridgeError(f"request is {len(line) - 1} bytes, over the {MAX_SERIAL_LINE}-byte USB line limit")
        try:
            with self.write_lock:
                self.ser.write(line)
                self.ser.flush()
        except (serial.SerialException, OSError) as e:
            with self.pending_lock:
                self.pending.pop(rid, None)
            raise BridgeError(f"write failed: {e}") from e
        try:
            msg = q.get(timeout=timeout)
        except queue.Empty:
            with self.pending_lock:
                self.pending.pop(rid, None)
            raise BridgeError(f"no reply to {method} {path} within {timeout:.1f} s") from None
        if "error" in msg and "body" not in msg:
            raise BridgeError(f"bridge rejected the request: {msg['error']}")
        return msg.get("body")


class HttpBridge:
    """Same request() interface as HueUsb, but through a running `serve`."""

    # No proxies: http_proxy or a macOS system proxy must not catch 127.0.0.1.
    _opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def __init__(self, base: str):
        self.base = base
        self.port = base

    def request(self, method: str, path: str, body=None, timeout: float = 5.0):
        data = None
        if body is not None and body != "":
            data = (body if isinstance(body, str) else json.dumps(body)).encode()
        req = urllib.request.Request(self.base + path, data=data, method=method.upper())
        try:
            with self._opener.open(req, timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:  # 502: serve couldn't reach the board
            try:
                return json.loads(e.read())
            except Exception:
                raise BridgeError(f"{self.base} answered HTTP {e.code}") from e
        except (urllib.error.URLError, OSError, json.JSONDecodeError) as e:
            raise BridgeError(f"{self.base}: {e}") from e

    def close(self) -> None:
        pass


def find_running_serve(base: str) -> dict | None:
    """Returns /api/config if a `serve` (or any Hue bridge) answers at base."""
    try:
        cfg = HttpBridge(base).request("GET", "/api/config", timeout=0.5)
    except BridgeError:
        return None
    return cfg if isinstance(cfg, dict) and cfg.get("bridgeid") else None


# ---- serve: Hue REST on localhost ---------------------------------------------------

def make_handler(bridge: HueUsb, quiet: bool):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        server_version = "DaisyHueUsb/1.0"

        def log_message(self, fmt, *args):  # replaced by one line per API call below
            pass

        def _send(self, status: int, payload: bytes, ctype: str) -> None:
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()
            self.wfile.write(payload)

        def _handle(self) -> None:
            path = self.path
            if path in ("/", ""):
                host = self.headers.get("Host", "127.0.0.1:8080")
                text = (f"Daisy Hue bridge over USB ({bridge.port})\n\n"
                        f"  curl http://{host}/api/{DEMO_USER}/lights\n"
                        f"  curl -X PUT -d '{{\"on\":true,\"bri\":254}}' "
                        f"http://{host}/api/{DEMO_USER}/lights/1/state\n")
                self._send(200, text.encode(), "text/plain; charset=utf-8")
                return
            if not (path == "/api" or path.startswith("/api/") or path.startswith("/api?")):
                self._send(404, b"Not found. The Hue API lives under /api\n", "text/plain")
                return
            if "chunked" in self.headers.get("Transfer-Encoding", "").lower():
                self.close_connection = True
                self._send(411, b"Send a Content-Length (chunked bodies aren't supported)\n", "text/plain")
                return
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                length = -1
            if length < 0:
                self.close_connection = True
                self._send(400, b"Bad Content-Length\n", "text/plain")
                return
            if length > MAX_BODY:
                self.rfile.read(length)
                reply = [{"error": {"type": 2, "address": "",
                                    "description": f"body too large (max {MAX_BODY} bytes)"}}]
                self._send(200, json.dumps(reply).encode(), "application/json")
                return
            body = self.rfile.read(length).decode("utf-8", "replace") if length else ""
            t0 = time.monotonic()
            try:
                reply = bridge.request(self.command, path, body)
                status = 200  # Hue answers 200 even for API errors
            except BridgeError as e:
                reply = [{"error": {"type": 901, "address": path, "description": str(e)}}]
                status = 502
            if not quiet:
                ms = (time.monotonic() - t0) * 1000
                print(f"{self.command:4} {path} -> {status} ({ms:.0f} ms)")
            self._send(status, json.dumps(reply).encode(), "application/json")

        def do_OPTIONS(self):
            self._send(204, b"", "text/plain")

        do_GET = do_PUT = do_POST = do_DELETE = _handle

    return Handler


def cmd_serve(bridge: HueUsb, args) -> int:
    server = ThreadingHTTPServer((args.host, args.http_port), make_handler(bridge, args.quiet))
    base = f"http://{args.host}:{args.http_port}"
    print(f"Hue v1 API for the USB bridge on {base}  (Ctrl-C to stop)")
    print(f"  curl {base}/api/{DEMO_USER}/lights")
    print(f"  curl -X PUT -d '{{\"on\":true,\"hue\":0,\"sat\":254,\"bri\":254}}' "
          f"{base}/api/{DEMO_USER}/lights/1/state")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        server.server_close()
    return 0


# ---- call ----------------------------------------------------------------------------

def cmd_call(bridge: HueUsb, args) -> int:
    body = args.body
    if body is not None:
        try:
            body = json.loads(body)
        except json.JSONDecodeError:
            pass  # sent raw, so you can see how the bridge reports invalid JSON
    reply = bridge.request(args.method, api_path(args.path), body)
    print(json.dumps(reply, indent=2))
    return 0


# ---- demo / hardware test -------------------------------------------------------------

class Checks:
    def __init__(self):
        self.failed = 0

    def check(self, label: str, ok: bool, detail: str = "") -> None:
        mark = "ok  " if ok else "FAIL"
        print(f"  [{mark}] {label}" + (f"  ({detail})" if detail and not ok else ""))
        if not ok:
            self.failed += 1


def all_success(reply) -> bool:
    return isinstance(reply, list) and reply and all("success" in r for r in reply)


def first_error_type(reply):
    if isinstance(reply, list) and reply and "error" in reply[0]:
        return reply[0]["error"].get("type")
    return None


def cmd_demo(bridge: HueUsb, args) -> int:
    c = Checks()
    put = lambda p, b: bridge.request("PUT", api_path(p), b)
    get = lambda p: bridge.request("GET", api_path(p))

    print("1. Bridge info")
    cfg = bridge.request("GET", "/api/config")
    c.check("GET /api/config has a bridgeid", isinstance(cfg, dict) and len(cfg.get("bridgeid", "")) == 16, str(cfg))
    full = get("/config")
    c.check("GET /config (authorized) has linkbutton", isinstance(full, dict) and "linkbutton" in full, str(full))

    print("2. List the lights")
    lights = get("/lights")
    c.check("five lights", isinstance(lights, dict) and sorted(lights) == ["1", "2", "3", "4", "5"], str(lights))
    for lid, light in sorted((lights or {}).items()):
        print(f"       {lid}  {light['name']:<10} {light['type']}")

    print("3. Scene 'Warm evening' with a 2 s fade")
    scene = {
        "1": {"on": True, "bri": 200, "hue": 6000, "sat": 230, "transitiontime": 20},
        "2": {"on": True, "bri": 160, "hue": 46000, "sat": 200, "transitiontime": 20},
        "3": {"on": True, "bri": 120, "transitiontime": 20},
        "4": {"on": True, "bri": 60, "transitiontime": 20},
        "5": {"on": False, "transitiontime": 20},
    }
    for lid, body in scene.items():
        reply = put(f"/lights/{lid}/state", body)
        c.check(f"PUT /lights/{lid}/state", all_success(reply) and len(reply) == len(body), str(reply))
    time.sleep(2.3)
    l1, l3 = get("/lights/1")["state"], get("/lights/3")["state"]
    c.check("light 1 reached bri 200, hue 6000", l1["on"] and l1["bri"] == 200 and l1["hue"] == 6000, str(l1))
    c.check("light 3 (white) reached bri 120", l3["on"] and l3["bri"] == 120, str(l3))

    print("4. Blink light 2 ('Blink this bulb')")
    c.check("alert select accepted", all_success(put("/lights/2/state", {"alert": "select"})))

    print("5. Hue error replies")
    c.check("unknown user -> error 1", first_error_type(bridge.request("GET", "/api/nobody/lights")) == 1)
    c.check("light 9 -> error 3", first_error_type(get("/lights/9")) == 3)
    c.check("invalid JSON -> error 2", first_error_type(put("/lights/1/state", "{not json")) == 2)
    bad = put("/lights/1/state", {"bri": "high"})
    c.check("bad value -> error 7", first_error_type(bad) == 7, str(bad))

    print("6. Pairing (virtual link button)")
    if args.skip_pairing:
        print("       skipped (--skip-pairing)")
    else:
        put("/config", {"linkbutton": False})
        refused = bridge.request("POST", "/api", {"devicetype": "hue_usb#demo"})
        c.check("POST /api without the button -> error 101", first_error_type(refused) == 101, str(refused))
        c.check("PUT /config linkbutton:true", all_success(put("/config", {"linkbutton": True})))
        paired = bridge.request("POST", "/api", {"devicetype": "hue_usb#demo"})
        user = paired[0].get("success", {}).get("username") if isinstance(paired, list) and paired else None
        c.check("POST /api returns a new username", bool(user), str(paired))
        if user:
            c.check("the new username can list lights", isinstance(bridge.request("GET", f"/api/{user}/lights"), dict))
        put("/config", {"linkbutton": False})

    print("7. All lights off with a 1 s fade (group 0)")
    c.check("PUT /groups/0/action", all_success(put("/groups/0/action", {"on": False, "transitiontime": 10})))
    time.sleep(1.2)
    off = get("/lights")
    c.check("every light is off", all(not l["state"]["on"] for l in off.values()), str(off))

    print()
    print("All checks passed." if c.failed == 0 else f"{c.failed} check(s) FAILED.")
    return 0 if c.failed == 0 else 1


# ---- main ------------------------------------------------------------------------------

def main() -> int:
    global DEMO_USER
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", help="serial port (default: auto-detect)")
    ap.add_argument("--log", action="store_true", help="also print the board's log lines")
    ap.add_argument("--user", default=DEMO_USER,
                    help="username for short paths and the demo (DEMO_USERNAME in secrets.h; default daisy-demo)")
    ap.add_argument("--direct", action="store_true",
                    help="call/demo: always open the serial port, even if `serve` is running")
    ap.add_argument("--serve-url", default="http://127.0.0.1:8080",
                    help="where call/demo look for a running `serve` (default http://127.0.0.1:8080)")
    sub = ap.add_subparsers(dest="cmd")

    s = sub.add_parser("serve", help="Hue REST API on localhost, forwarded over USB (default)")
    s.add_argument("--host", default="127.0.0.1", help="address to listen on (default 127.0.0.1)")
    s.add_argument("--http-port", type=int, default=8080, help="port to listen on (default 8080)")
    s.add_argument("--quiet", action="store_true", help="don't print one line per request")

    c = sub.add_parser("call", help="send one request and print the reply")
    c.add_argument("method", help="GET, PUT or POST")
    c.add_argument("path", help="e.g. /lights/1/state (or a full /api/<user>/... path)")
    c.add_argument("body", nargs="?", help="JSON body, e.g. '{\"on\":true}'")

    d = sub.add_parser("demo", help="scripted tour that checks every reply")
    d.add_argument("--skip-pairing", action="store_true", help="don't add a paired username")

    sys.stdout.reconfigure(line_buffering=True)  # request log lines show up when piped
    args = ap.parse_args()
    if not args.cmd:
        args = ap.parse_args([*sys.argv[1:], "serve"])
    DEMO_USER = args.user

    try:
        cfg = None
        if args.cmd in ("call", "demo") and not args.direct:
            cfg = find_running_serve(args.serve_url.rstrip("/"))
            if cfg:
                bridge = HttpBridge(args.serve_url.rstrip("/"))
        if not cfg:
            port = args.port or find_port()
            bridge = HueUsb(port, show_logs=args.log)
            cfg = bridge.start()
        print(f"Connected to {cfg.get('name')} ({cfg.get('bridgeid')}) via {bridge.port}", file=sys.stderr)
        handler = {"serve": cmd_serve, "call": cmd_call, "demo": cmd_demo}[args.cmd]
        return handler(bridge, args)
    except BridgeError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    finally:
        if "bridge" in locals():
            bridge.close()


if __name__ == "__main__":
    sys.exit(main())
