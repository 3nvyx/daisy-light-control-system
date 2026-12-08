"""Hand-laid UML state diagrams (orthogonal arrows) for Daisy."""
FILL, STROKE, LINE, TXT = "#dbe7f4", "#7f9fc2", "#5f7590", "#1f1f1f"
BW, BH = 170, 50

def svg(w, h, title, states, edges, start, end=None):
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" font-family="Helvetica, Arial, sans-serif">',
         '<defs><marker id="a" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse">'
         f'<path d="M0,0 L10,5 L0,10 z" fill="{LINE}"/></marker></defs>',
         f'<rect width="{w}" height="{h}" fill="white"/>',
         f'<text x="{w/2}" y="44" font-size="24" text-anchor="middle" fill="{TXT}">{title}</text>']
    sx, sy = start
    o.append(f'<circle cx="{sx}" cy="{sy}" r="11" fill="black"/>')
    if end:
        ex, ey = end
        o.append(f'<circle cx="{ex}" cy="{ey}" r="13" fill="white" stroke="black" stroke-width="2"/><circle cx="{ex}" cy="{ey}" r="8" fill="black"/>')
    for pts, label, lx, ly, anchor in edges:
        p = " ".join(f"{x},{y}" for x, y in pts)
        o.append(f'<polyline points="{p}" fill="none" stroke="{LINE}" stroke-width="1.8" marker-end="url(#a)"/>')
        o.append(f'<text x="{lx}" y="{ly}" font-size="16" text-anchor="{anchor}" fill="{TXT}">{label}</text>')
    for name, (x, y) in states.items():
        o.append(f'<rect x="{x-BW/2}" y="{y-BH/2}" width="{BW}" height="{BH}" rx="10" fill="{FILL}" stroke="{STROKE}" stroke-width="1.8"/>')
        o.append(f'<text x="{x}" y="{y+6}" font-size="19" text-anchor="middle" fill="{TXT}">{name}</text>')
    o.append('</svg>')
    return "\n".join(o)

T, B = -BH / 2, BH / 2  # top / bottom offsets

# ---------- Scene lifecycle (Design Mode) ----------
S = {"Draft": (400, 220), "Saved": (400, 440), "Locked": (400, 660), "Deleted": (840, 660)}
D, Sv, L, Dl = S["Draft"], S["Saved"], S["Locked"], S["Deleted"]
scene = svg(1060, 820, "Scene lifecycle state diagram (Design Mode)", S, [
    ([(400, 101), (400, D[1] + T)], "create scene", 412, 150, "start"),
    ([(370, D[1] + B), (370, Sv[1] + T)], "save / exit &amp; discard changes", 358, 335, "end"),
    ([(430, Sv[1] + T), (430, D[1] + B)], "edit", 442, 335, "start"),
    ([(370, Sv[1] + B), (370, L[1] + T)], "lock", 358, 555, "end"),
    ([(430, L[1] + T), (430, Sv[1] + B)], "unlock", 442, 555, "start"),
    ([(D[0] + BW / 2, 220), (870, 220), (870, Dl[1] + T)], "exit / never saved", 650, 208, "middle"),
    ([(Sv[0] + BW / 2, 440), (810, 440), (810, Dl[1] + T)], "delete / confirmed", 650, 428, "middle"),
    ([(840, Dl[1] + B), (840, 752)], "", 0, 0, "start"),
], start=(400, 90), end=(840, 765))
open("state-scene.svg", "w").write(scene)

# ---------- Light control (Operation Mode) ----------
S2 = {"Disconnected": (260, 200), "Idle": (260, 420), "Transitioning": (260, 640),
      "SceneActive": (260, 860), "Error": (780, 640)}
Dc, I, Tr, A, E = (S2[k] for k in ["Disconnected", "Idle", "Transitioning", "SceneActive", "Error"])
lights = svg(1020, 940, "Light control state diagram (Operation Mode)", S2, [
    ([(260, 101), (260, Dc[1] + T)], "sign in", 272, 145, "start"),
    ([(260, Dc[1] + B), (260, I[1] + T)], "bridge connected", 272, 315, "start"),
    ([(260, I[1] + B), (260, Tr[1] + T)], "activate scene / All On / All Off", 272, 535, "start"),
    ([(230, Tr[1] + B), (230, A[1] + T)], "transition time elapsed", 218, 755, "end"),
    ([(290, A[1] + T), (290, Tr[1] + B)], "activate another scene", 302, 755, "start"),
    ([(Tr[0] + BW / 2, 640), (E[0] - BW / 2, 640)], "Hue API call fails", 520, 628, "middle"),
    ([(Dc[0] + BW / 2, 190), (760, 190), (760, E[1] + T)], "bridge unreachable", 560, 178, "middle"),
    ([(810, E[1] + T), (810, 212), (Dc[0] + BW / 2, 212)], "retry", 822, 420, "start"),
], start=(260, 90))
open("state-lights.svg", "w").write(lights)
print("ok")
