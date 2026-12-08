import math, subprocess, re

# Layout in px, y down. Converted to graphviz points (y up).
ENT = {  # name: (x, y, weak)
    "Designer": (0, 0, False),
    "Customer": (0, 900, False),
    "Scene": (900, 0, False),
    "Light Group": (1750, 0, True),
    "Load": (900, 1200, False),
    "Hue Bridge": (0, 1650, False),
}
REL = {  # name: (x, y, identifying)
    "Creates": (450, 0, False),
    "Has": (0, 450, False),
    "Assigned to": (450, 450, False),
    "Transitions\nto": (900, -330, False),
    "Has group": (1350, 0, True),
    "Contains": (900, 600, False),
    "Includes": (1750, 600, False),
    "Owns": (0, 1300, False),
    "Controls": (450, 1425, False),
}
# (relationship, entity, cardinality at entity end, total participation)
LINKS = [
    ("Creates", "Designer", "1", False), ("Creates", "Scene", "N", False),
    ("Has", "Designer", "1", False), ("Has", "Customer", "N", False),
    ("Assigned to", "Scene", "M", False), ("Assigned to", "Customer", "N", False),
    ("Has group", "Scene", "1", False), ("Has group", "Light Group", "N", True),
    ("Contains", "Scene", "M", False), ("Contains", "Load", "N", False),
    ("Includes", "Light Group", "M", False), ("Includes", "Load", "N", False),
    ("Owns", "Customer", "1", False), ("Owns", "Hue Bridge", "1", False),
    ("Controls", "Hue Bridge", "1", False), ("Controls", "Load", "N", False),
]
NAME_PARTS = [("First name", 150), ("Middle name", 195), ("Last name", 240)]
# owner: [(label, angle_deg, radius, kind, children)] kind: key | partial | plain
ATTR = {
    "Designer": [("DesignerID", 135, 210, "key"), ("Email", 90, 200, "plain"),
                 ("Avatar", 40, 210, "plain"), ("Name", 180, 230, "plain", "L"),
                 ("AccountCreationDate", 235, 290, "plain"), ("LastLoginDate", 310, 250, "plain")],
    "Customer": [("CustomerID", 135, 220, "key"), ("Email", 175, 230, "plain"),
                 ("Name", 215, 240, "plain", "L"), ("Avatar", 10, 210, "plain"),
                 ("AccountCreationDate", 322, 320, "plain"), ("LastLoginDate", 350, 240, "plain")],
    "Scene": [("SceneID", 162, 260, "key"), ("SceneName", 135, 330, "plain"),
              ("Description", 45, 330, "plain"), ("IsDefault", 15, 260, "plain"),
              ("IsLocked", 345, 260, "plain"), ("CreatedDate", 320, 270, "plain"),
              ("LastEditedDate", 300, 320, "plain"), ("LastSavedDate", 200, 250, "plain")],
    "Light Group": [("GroupName", 90, 170, "partial"), ("GroupColor", 30, 220, "plain"),
                    ("GroupBrightness", 330, 230, "plain")],
    "Load": [("LoadID", 160, 230, "key"), ("LoadName", 125, 230, "plain"),
             ("HueDeviceID", 0, 240, "plain"), ("Location", 320, 230, "plain"),
             ("IsReachable", 270, 200, "plain")],
    "Hue Bridge": [("BridgeID", 150, 230, "key"), ("BridgeAddress", 190, 250, "plain"),
                   ("ConnectionStatus", 240, 250, "plain"), ("LastErrorMessage", 305, 260, "plain"),
                   ("LastSyncDate", 340, 240, "plain")],
    "Transitions\nto": [("DurationSeconds", 0, 260, "plain")],
    "Assigned to": [("AssignedDate", 10, 210, "plain"), ("IsFavorite", 325, 190, "plain")],
    "Contains": [("Color", 25, 190, "plain"), ("Brightness", 0, 200, "plain"), ("IsOn", 335, 190, "plain")],
}

def pos(x, y):
    return f'"{x:.1f},{-y:.1f}"'

def nid(s):
    return re.sub(r"\W", "_", s)

out = ['graph ERD {', 'graph [splines=line, outputorder=edgesfirst, pad=0.4, bgcolor=white];',
       'node [fontname="Helvetica", fontsize=20, penwidth=1.8, style=filled, fillcolor=white];',
       'edge [penwidth=1.6, fontname="Helvetica-Bold", fontsize=22];']
places = {}
for n, (x, y, weak) in ENT.items():
    places[n] = (x, y)
    per = 2 if weak else 1
    out.append(f'{nid(n)} [label="{n}", shape=box, pos={pos(x,y)}, peripheries={per}, fontsize=24, margin="0.28,0.14"];')
for n, (x, y, ident) in REL.items():
    places[n] = (x, y)
    per = 2 if ident else 1
    lab = n.replace("\n", "\\n")
    out.append(f'{nid(n)} [label="{lab}", shape=diamond, pos={pos(x,y)}, peripheries={per}, margin="0.02,0.02"];')

partials = []
for owner, attrs in ATTR.items():
    ox, oy = places[owner]
    for a in attrs:
        label, ang, r, kind = a[:4]
        x = ox + r * math.cos(math.radians(ang)); y = oy - r * math.sin(math.radians(ang))
        aid = nid(owner) + "__" + nid(label)
        if kind == "key":
            lab = f"<<U>{label}</U>>"
        else:
            lab = f'"{label}"'
            if kind == "partial":
                partials.append(label)
        out.append(f'{aid} [label={lab}, shape=ellipse, pos={pos(x,y)}, margin="0.08,0.04"];')
        out.append(f'{nid(owner)} -- {aid};')
        if len(a) > 4:  # composite Name
            for cl, ca in NAME_PARTS:
                cx = x + 175 * math.cos(math.radians(ca)); cy = y - 165 * math.sin(math.radians(ca))
                cid = aid + "__" + nid(cl)
                out.append(f'{cid} [label="{cl}", shape=ellipse, pos={pos(cx,cy)}, margin="0.08,0.04"];')
                out.append(f'{aid} -- {cid};')

for rel, ent, card, total in LINKS:
    col = 'color="black:invis:black", penwidth=1.3' if total else ''
    extra = ''
    if rel.startswith("Transitions"):
        continue
    out.append(f'{nid(rel)} -- {nid(ent)} [headlabel="{card}", labeldistance=2.4, labelangle=28 {"," + col if col else ""}];')
# recursive relationship Scene -> Scene
t = nid("Transitions\nto")
out.append(f'{t}:w -- Scene:nw [headlabel="from", fontsize=14, fontname="Helvetica-Oblique", labeldistance=3.2, labelangle=40];')
out.append(f'{t}:e -- Scene:ne [headlabel="to", fontsize=14, fontname="Helvetica-Oblique", labeldistance=2.6, labelangle=-40];')
out.append('}')
open("erd-chen.dot", "w").write("\n".join(out))
svg = subprocess.run(["neato", "-n", "-Tsvg", "erd-chen.dot"], capture_output=True, text=True, check=True).stdout

# dashed underline for partial keys (weak-entity discriminator)
def add_dash(m):
    txt = m.group(0)
    xm = re.search(r'x="([\d.\-]+)"', txt); ym = re.search(r'y="([\d.\-]+)"', txt)
    x, y = float(xm.group(1)), float(ym.group(1))
    w = 0
    label = re.sub(r"<[^>]+>", "", txt)
    w = len(label) * 10.8
    return txt + f'\n<line x1="{x-w/2:.1f}" y1="{y+4:.1f}" x2="{x+w/2:.1f}" y2="{y+4:.1f}" stroke="black" stroke-width="1.4" stroke-dasharray="5,4"/>'
for p in partials:
    svg = re.sub(r'<text[^>]*>' + re.escape(p) + r'</text>', add_dash, svg)
open("erd-chen.svg", "w").write(svg)
print("ok")
