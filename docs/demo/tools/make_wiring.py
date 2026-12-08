#!/usr/bin/env python3
"""Generates docs/demo/wiring.svg (hand-laid-out coordinates, auto wire hops)."""
import sys

OUT = sys.argv[1]
W, H = 1800, 1460
FONT = "Helvetica, Arial, sans-serif"

C = {
    "v33": "#d32f2f", "gnd": "#212121", "sig": "#ef6c00", "sda": "#1e63c6",
    "scl": "#e0a800", "btn": "#2e7d32", "railg": "#1e63c6", "railp": "#d32f2f",
}

out = []          # svg fragments, drawn in order
wires = []        # (points, color, width)
dots = []         # junction dots
RAILS = []        # horizontal rail segments for crossing detection


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def text(x, y, s, size=15, weight="normal", fill="#222", anchor="middle", extra=""):
    out.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
               f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" {extra}>{esc(s)}</text>')


def wire(color, *pts, width=4):
    wires.append((list(pts), color, width))


def dot(x, y, color="#212121"):
    dots.append((x, y, color))


# ---------------------------------------------------------------- background
out.append(f'<rect width="{W}" height="{H}" fill="#ffffff"/>')
out.append('<defs><pattern id="holes" width="20" height="20" patternUnits="userSpaceOnUse">'
           '<circle cx="10" cy="10" r="1.6" fill="#e4dccb"/></pattern>'
           '<radialGradient id="rgbglow" cx="40%" cy="35%" r="70%">'
           '<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9dde3"/></radialGradient>'
           '<radialGradient id="whiteglow" cx="40%" cy="35%" r="70%">'
           '<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f1ead2"/></radialGradient>'
           '</defs>')
out.append(f'<rect x="20" y="88" width="{W-40}" height="1000" rx="18" fill="#f8f4ea" stroke="#e2d8c2"/>')
out.append(f'<rect x="20" y="88" width="{W-40}" height="1000" rx="18" fill="url(#holes)"/>')

text(40, 42, "Daisy demo bridge: wiring diagram", 30, "bold", anchor="start")
text(40, 72, "ESP32 + 2 RGB LEDs + 3 white LEDs + OLED + link button. "
     "Every LED leg that goes to a GPIO pin gets its own resistor: 100 Ω for white LEDs and blue legs, 220 Ω for red and green.", 17, fill="#444", anchor="start")

# ---------------------------------------------------------------- ESP32 board
BX0, BX1, BY0 = 760, 1040, 128
PIN0, STEP = 170, 40
LEFT = ["3V3", "EN", "VP", "VN", "34", "35", "32", "33", "25", "26", "27", "14", "12", "GND",
        "13", "SD2", "SD3", "CMD", "5V"]
RIGHT = ["GND", "23", "22", "TX", "RX", "21", "GND", "19", "18", "5", "17", "16", "4", "0", "2",
         "15", "SD1", "SD0", "CLK"]
BY1 = PIN0 + STEP * (len(LEFT) - 1) + 40
LX, RX = BX0 + 14, BX1 - 14   # pin header x


def pin_y(side, name, nth=0):
    lst = LEFT if side == "L" else RIGHT
    idx = [i for i, n in enumerate(lst) if n == name][nth]
    return PIN0 + STEP * idx


USED_L = {"3V3": "v33", "32": "sig", "33": "btn", "25": "sig", "26": "sig", "27": "sig", "GND": "gnd"}
USED_R = {"23": "sig", "22": "scl", "21": "sda", "19": "sig", "18": "sig", "17": "sig", "16": "sig"}

out.append(f'<rect x="{BX0}" y="{BY0}" width="{BX1-BX0}" height="{BY1-BY0}" rx="12" '
           f'fill="#1f3b4d" stroke="#0f2533" stroke-width="3"/>')
# WROOM module (metal can + antenna)
out.append(f'<rect x="845" y="{BY0+10}" width="110" height="150" rx="4" fill="#b9c0c7" stroke="#7d868f"/>')
out.append(f'<rect x="845" y="{BY0+10}" width="110" height="30" fill="#24323c"/>')
text(900, BY0 + 92, "ESP32", 16, "bold", "#333")
text(900, BY0 + 110, "WROOM-32", 12, fill="#333")
text(900, 610, "ESP32 DevKit", 22, "bold", "#ffffff", extra='transform="rotate(-90 900 610)"')
text(900, 820, "38-pin shown", 13, fill="#cfe3ef", extra='transform="rotate(-90 900 820)"')
# USB-C
out.append(f'<rect x="868" y="{BY1-4}" width="64" height="30" rx="6" fill="#9aa3ab" stroke="#5f6870"/>')
text(900, BY1 + 46, "USB-C (to your computer)", 13, fill="#444")

for side, names, used, px in (("L", LEFT, USED_L, LX), ("R", RIGHT, USED_R, RX)):
    for i, n in enumerate(names):
        y = PIN0 + STEP * i
        is_used = n in used and not (n == "GND" and side == "L" and i != LEFT.index("GND"))
        if side == "R" and n == "GND":
            is_used = False
        out.append(f'<rect x="{px-7}" y="{y-7}" width="14" height="14" rx="2" '
                   f'fill="{"#ffd54f" if is_used else "#c9a227"}" stroke="#3a2f00" stroke-width="1"/>')
        label = n
        if n.isdigit():
            label = f"GPIO{n}" if is_used else n
        anchor = "start" if side == "L" else "end"
        tx = px + 14 if side == "L" else px - 14
        if is_used:
            col = C[used[n]]
            w = 12 + 9 * len(label)
            bx = tx - 3 if side == "L" else tx - w + 3
            out.append(f'<rect x="{bx}" y="{y-11}" width="{w}" height="21" rx="4" fill="#ffffff" '
                       f'stroke="{col}" stroke-width="2.5"/>')
            text(tx + (1 if side == "L" else -1), y + 5, label, 14, "bold", "#111", anchor)
        else:
            text(tx, y + 5, label, 12, fill="#8fb1c4", anchor=anchor)

# ---------------------------------------------------------------- rails
GND_Y, V33_Y = 1010, 1052
RAILS.append((100, 1740, GND_Y))
RAILS.append((40, 1760, V33_Y))
out.append(f'<line x1="100" y1="{GND_Y}" x2="1740" y2="{GND_Y}" stroke="{C["railg"]}" stroke-width="8" stroke-linecap="round"/>')
out.append(f'<line x1="40" y1="{V33_Y}" x2="1760" y2="{V33_Y}" stroke="{C["railp"]}" stroke-width="8" stroke-linecap="round"/>')
text(990, GND_Y - 12, "−  GND rail (blue edge line)", 15, "bold", C["railg"], "start")
text(150, V33_Y + 26, "+  3.3 V rail (red edge line)", 15, "bold", C["railp"], "start")

# ---------------------------------------------------------------- component helpers
BANDS = {220: ["#c62828", "#c62828", "#6d4c41", "#c9a227"], 100: ["#6d4c41", "#111111", "#6d4c41", "#c9a227"]}

def resistor(cx, cy, vertical=False, ohms=220):
    w, h = 56, 18
    out.append(f'<rect x="{cx-w/2}" y="{cy-h/2}" width="{w}" height="{h}" rx="8" fill="#e8cfa0" stroke="#8a6d3b" stroke-width="1.5"/>')
    for k, col in enumerate(BANDS[ohms]):
        bx = cx - 17 + k * 10 + (6 if k == 3 else 0)
        out.append(f'<rect x="{bx}" y="{cy-h/2}" width="5" height="{h}" fill="{col}"/>')
    text(cx, cy + 27, f"{ohms} Ω", 13, "bold", "#6b4f1d")


def white_led(cx, cy, anode_side, title):
    """LED drawn sideways. anode_side='L' means the long (+) leg points left."""
    out.append(f'<circle cx="{cx}" cy="{cy}" r="20" fill="url(#whiteglow)" stroke="#9e9e9e" stroke-width="2"/>')
    # flat side marks the cathode
    fx = cx + 20 if anode_side == "L" else cx - 20
    out.append(f'<line x1="{fx}" y1="{cy-14}" x2="{fx}" y2="{cy+14}" stroke="#616161" stroke-width="4"/>')
    ax = cx - 34 if anode_side == "L" else cx + 34
    kx = cx + 30 if anode_side == "L" else cx - 30
    text(ax, cy - 12, "+", 18, "bold", "#c62828")
    text(kx, cy - 12, "−", 18, "bold", "#333")
    text(cx, cy + 40, "long leg = +", 12, fill="#555")
    text(cx, cy - 32, title, 15, "bold", "#111")


def rgb_led(cx, cy, inputs_side, rows, title, subtitle):
    r = 72
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#rgbglow)" stroke="#8d96a0" stroke-width="2.5"/>')
    text(cx, cy + 6, "RGB", 20, "bold", "#56606b")
    for (y, ch) in rows:
        dx = (r * r - (y - cy) ** 2) ** 0.5
        ex = cx + dx if inputs_side == "R" else cx - dx
        col = {"R": "#e53935", "G": "#43a047", "B": "#1e88e5"}[ch]
        out.append(f'<circle cx="{ex}" cy="{y}" r="9" fill="{col}" stroke="#fff" stroke-width="2"/>')
        text(ex + (-24 if inputs_side == "R" else 24), y + 6, ch, 16, "bold", col)
    text(cx, cy + r + 24, title, 15, "bold", "#111")
    text(cx, cy + r + 42, subtitle, 13, fill="#555")


# ---------------------------------------------------------------- RIGHT side circuits
# Light 3 / Cove 1 on GPIO23
y23 = pin_y("R", "23")
wire(C["sig"], (RX, y23), (1632, y23))
wire(C["gnd"], (1668, y23), (1730, y23), (1730, GND_Y)); dot(1730, GND_Y)

# OLED on GPIO22 (SCL) / GPIO21 (SDA)
OX0, OY0, OX1, OY1 = 1520, 290, 1705, 440
y22, y21 = pin_y("R", "22"), pin_y("R", "21")
P_SDA, P_SCL, P_VCC, P_GND = 320, 350, 380, 410
wire(C["scl"], (RX, y22), (1420, y22), (1420, P_SCL), (OX0, P_SCL))
wire(C["sda"], (RX, y21), (1395, y21), (1395, P_SDA), (OX0, P_SDA))
wire(C["v33"], (OX0, P_VCC), (1470, P_VCC), (1470, V33_Y)); dot(1470, V33_Y, C["railp"])
wire(C["gnd"], (OX0, P_GND), (1495, P_GND), (1495, GND_Y)); dot(1495, GND_Y)

# Light 4 / Cove 2 on GPIO19
y19 = pin_y("R", "19")
wire(C["sig"], (RX, y19), (1290, y19))
wire(C["gnd"], (1330, y19), (1372, y19), (1372, GND_Y)); dot(1372, GND_Y)

# Light 1 / RGB #1 on GPIO18 (B), 17 (G), 16 (R)
R1C = (1250, 560)
rows1 = [(500, "B", "18"), (560, "G", "17"), (620, "R", "16")]
for ry, ch, gp in rows1:
    py = pin_y("R", gp)
    edge = R1C[0] - (72 ** 2 - (ry - R1C[1]) ** 2) ** 0.5
    wire(C["sig"], (RX, py), (1062, py), (1062, ry), (edge, ry))
wire(C["gnd"], (R1C[0] + 72, R1C[1]), (1345, R1C[1]), (1345, GND_Y)); dot(1345, GND_Y)

# ---------------------------------------------------------------- LEFT side circuits
# 3V3 -> around the far left -> + rail
y33v = pin_y("L", "3V3")
wire(C["v33"], (LX, y33v), (728, y33v), (728, 104), (40, 104), (40, V33_Y)); dot(40, V33_Y, C["railp"])
# Board GND -> GND rail
yg = pin_y("L", "GND")
wire(C["gnd"], (LX, yg), (728, yg), (728, GND_Y)); dot(728, GND_Y)

# Light 5 / Desk on GPIO32
y32 = pin_y("L", "32")
DESK_Y = 330
wire(C["sig"], (LX, y32), (748, y32), (748, DESK_Y), (208, DESK_Y))
wire(C["gnd"], (172, DESK_Y), (110, DESK_Y), (110, GND_Y)); dot(110, GND_Y)

# Link button on GPIO33
yb = pin_y("L", "33")
wire(C["btn"], (LX, yb), (423, yb))
wire(C["gnd"], (377, yb), (330, yb), (330, GND_Y)); dot(330, GND_Y)

# Light 2 / RGB #2 on GPIO25 (R), 26 (G), 27 (B)
R2C = (560, 560)
rows2 = [(500, "R", "25"), (560, "G", "26"), (620, "B", "27")]
for ry, ch, gp in rows2:
    py = pin_y("L", gp)
    edge = R2C[0] + (72 ** 2 - (ry - R2C[1]) ** 2) ** 0.5
    wire(C["sig"], (LX, py), (740, py), (740, ry), (edge, ry))
wire(C["gnd"], (R2C[0] - 72, R2C[1]), (465, R2C[1]), (465, GND_Y)); dot(465, GND_Y)

# ---------------------------------------------------------------- render wires with hops
def segments(pts):
    return [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]


horiz = []  # (x1, x2, y, wire_index)
for wi, (pts, _, _) in enumerate(wires):
    for (a, b) in segments(pts):
        if a[1] == b[1]:
            horiz.append((min(a[0], b[0]), max(a[0], b[0]), a[1], wi))
for (x1, x2, y) in RAILS:
    horiz.append((x1, x2, y, -1))

HOP = 8
hop_count = 0
for wi, (pts, col, width) in enumerate(wires):
    d = f"M {pts[0][0]:.1f} {pts[0][1]:.1f}"
    for (a, b) in segments(pts):
        if a[0] == b[0]:  # vertical: look for crossings
            x = a[0]
            lo, hi = sorted((a[1], b[1]))
            ys = sorted({hy for (hx1, hx2, hy, hw) in horiz
                         if hw != wi and hx1 + 0.5 < x < hx2 - 0.5 and lo + 0.5 < hy < hi - 0.5},
                        reverse=b[1] < a[1])
            sgn = 1 if b[1] > a[1] else -1
            for yc in ys:
                hop_count += 1
                d += f" L {x:.1f} {yc - sgn*HOP:.1f} A {HOP} {HOP} 0 0 {1 if sgn > 0 else 0} {x:.1f} {yc + sgn*HOP:.1f}"
        d += f" L {b[0]:.1f} {b[1]:.1f}"
    out.append(f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="{width+6}" stroke-linejoin="round" stroke-linecap="round"/>')
    out.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>')
print("hops:", hop_count, file=sys.stderr)

for (x, y, col) in dots:
    out.append(f'<circle cx="{x}" cy="{y}" r="7" fill="{col}" stroke="#fff" stroke-width="2"/>')

# ---------------------------------------------------------------- components (on top of wires)
# Right side
resistor(1560, y23, ohms=100)
white_led(1650, y23, "L", "Light 3 · Cove 1")

out.append(f'<rect x="{OX0}" y="{OY0}" width="{OX1-OX0}" height="{OY1-OY0}" rx="8" fill="#1c4e9a" stroke="#0d2f63" stroke-width="2"/>')
out.append(f'<rect x="{OX0+62}" y="{OY0+16}" width="{OX1-OX0-76}" height="{OY1-OY0-32}" rx="3" fill="#0b0b0b"/>')
text(OX0 + 62 + (OX1 - OX0 - 76) / 2, OY0 + 70, "OLED", 18, "bold", "#7fd3ff")
text(OX0 + 62 + (OX1 - OX0 - 76) / 2, OY0 + 92, "128×64", 13, fill="#7fd3ff")
for py, lab in ((P_SDA, "SDA"), (P_SCL, "SCL"), (P_VCC, "VCC"), (P_GND, "GND")):
    out.append(f'<rect x="{OX0-6}" y="{py-6}" width="12" height="12" fill="#c9a227" stroke="#3a2f00"/>')
    text(OX0 + 12, py + 5, lab, 13, "bold", "#ffffff", "start")
text((OX0 + OX1) / 2, OY0 - 12, "0.96\" OLED (SSD1306, I2C)", 15, "bold", "#111")
text((OX0 + OX1) / 2, OY1 + 22, "match the pin LABELS printed", 12, fill="#555")
text((OX0 + OX1) / 2, OY1 + 38, "on your OLED, not their order", 12, fill="#555")

resistor(1200, y19, ohms=100)
white_led(1310, y19, "L", "Light 4 · Cove 2")

for ry, ch, gp in rows1:
    resistor(1130, ry, ohms=100 if ch == "B" else 220)
rgb_led(R1C[0], R1C[1], "L", [(r[0], r[1]) for r in rows1], "Light 1 · Pendant L", "RGB LED #1")

text(1335, 830, "common (longest) leg → GND", 12, "bold", "#212121", extra='transform="rotate(-90 1335 830)"')
text(480, 830, "common (longest) leg → GND", 12, "bold", "#212121", extra='transform="rotate(-90 480 830)"')

# Left side
resistor(300, DESK_Y, ohms=100)
white_led(190, DESK_Y, "R", "Light 5 · Desk")

out.append(f'<rect x="377" y="{yb-23}" width="46" height="46" rx="5" fill="#37474f" stroke="#1c262b" stroke-width="2"/>')
out.append(f'<circle cx="400" cy="{yb}" r="13" fill="#90a4ae" stroke="#263238" stroke-width="2"/>')
text(400, yb - 34, "Link button", 15, "bold", "#111")
text(400, yb + 42, "diagonal legs", 12, fill="#555")

for ry, ch, gp in rows2:
    resistor(670, ry, ohms=100 if ch == "B" else 220)
rgb_led(R2C[0], R2C[1], "R", [(r[0], r[1]) for r in rows2], "Light 2 · Pendant R", "RGB LED #2")

# ---------------------------------------------------------------- bottom panels
PY = 1110


def panel(x, w, title):
    out.append(f'<rect x="{x}" y="{PY}" width="{w}" height="330" rx="14" fill="#fafafa" stroke="#d6d6d6"/>')
    text(x + 20, PY + 34, title, 18, "bold", "#111", "start")


# Legend
panel(20, 560, "Wire colours")
items = [("v33", "3.3 V power (red)"), ("gnd", "GND / ground (black)"),
         ("sig", "LED signal: GPIO → resistor → LED (orange)"),
         ("sda", "OLED SDA, data (blue)"), ("scl", "OLED SCL, clock (yellow)"),
         ("btn", "Button signal (green)")]
for i, (k, lab) in enumerate(items):
    y = PY + 68 + i * 34
    out.append(f'<line x1="44" y1="{y}" x2="104" y2="{y}" stroke="{C[k]}" stroke-width="6" stroke-linecap="round"/>')
    text(120, y + 5, lab, 15, anchor="start")
y = PY + 68 + 6 * 34
out.append(f'<circle cx="74" cy="{y}" r="7" fill="#212121"/>')
text(120, y + 5, "dot = connected to the rail", 15, anchor="start")
y += 34
out.append(f'<path d="M 44 {y} L 104 {y}" stroke="#212121" stroke-width="4"/>')
out.append(f'<path d="M 74 {y-22} L 74 {y-8} A 8 8 0 0 1 74 {y+8} L 74 {y+12}" fill="none" stroke="{C["v33"]}" stroke-width="4"/>')
text(120, y + 5, "little hop = wires cross, NOT connected", 15, anchor="start")

# LED legs
panel(600, 560, "Which leg is which?")
# single LED
lx, ly = 700, PY + 130
out.append(f'<path d="M {lx-22} {ly} A 22 22 0 0 1 {lx+22} {ly} L {lx+22} {ly+30} L {lx-22} {ly+30} Z" fill="url(#whiteglow)" stroke="#9e9e9e" stroke-width="2"/>')
out.append(f'<line x1="{lx+22}" y1="{ly-2}" x2="{lx+22}" y2="{ly+30}" stroke="#616161" stroke-width="4"/>')
out.append(f'<line x1="{lx-10}" y1="{ly+30}" x2="{lx-10}" y2="{ly+130}" stroke="#9e9e9e" stroke-width="4"/>')
out.append(f'<line x1="{lx+10}" y1="{ly+30}" x2="{lx+10}" y2="{ly+100}" stroke="#9e9e9e" stroke-width="4"/>')
text(lx - 18, ly + 150, "long = +", 13, "bold", "#c62828", "end")
text(lx + 18, ly + 120, "short = −", 13, "bold", "#333", "start")
text(lx, ly - 34, "White LED", 15, "bold")
text(lx + 54, ly + 22, "flat edge = −", 12, fill="#555", anchor="start")
# RGB LED
gx, gy = 1000, PY + 130
out.append(f'<path d="M {gx-34} {gy} A 34 34 0 0 1 {gx+34} {gy} L {gx+34} {gy+34} L {gx-34} {gy+34} Z" fill="url(#rgbglow)" stroke="#8d96a0" stroke-width="2"/>')
legs = [(-24, 95, "R", "#e53935"), (-8, 125, "common", "#212121"), (8, 105, "G", "#43a047"), (24, 105, "B", "#1e88e5")]
for dx, ln, lab, col in legs:
    out.append(f'<line x1="{gx+dx}" y1="{gy+34}" x2="{gx+dx}" y2="{gy+34+ln}" stroke="#9e9e9e" stroke-width="4"/>')
text(gx - 24, gy + 148, "R", 15, "bold", "#e53935")
text(gx - 8, gy + 178, "common", 13, "bold", "#212121", "end")
text(gx - 8, gy + 192, "(longest)", 12, fill="#555", anchor="end")
text(gx + 8, gy + 158, "G", 15, "bold", "#43a047")
text(gx + 26, gy + 158, "B", 15, "bold", "#1e88e5")
text(gx, gy - 62, "RGB LED", 15, "bold")
text(gx, gy - 44, "(usual order, check yours)", 12, fill="#555")

# Notes
panel(1180, 600, "Good to know")
notes = [
    ("Common-ANODE RGB LED?", "Its longest leg goes to the RED 3.3 V rail, not GND,"),
    ("", "and uncomment -DRGB_COMMON_ANODE=1 in platformio.ini."),
    ("30-pin board?", "Same GPIO numbers (printed D16, D17 …). Its 3V3 pin"),
    ("", "is the last pin on the right; GND is next to it."),
    ("Resistors:", "100 Ω = brown-black-brown. 220 Ω = red-red-brown."),
    ("", "No 100 Ω? Two 220 Ω side by side work. Either way round."),
    ("Button:", "4-leg buttons: use two diagonally opposite legs."),
    ("ESP32 is wide:", "bridge it across two breadboards side by side."),
]
# simpler two-column notes rendering
yy = PY + 70
for b, rest in notes:
    if b:
        text(1200, yy, b, 14, "bold", "#111", "start")
        yy += 19
    text(1214, yy, rest, 14, fill="#333", anchor="start")
    yy += 23

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">\n'
       + "\n".join(out) + "\n</svg>\n")
open(OUT, "w").write(svg)
print("wrote", OUT, file=sys.stderr)
