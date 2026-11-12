"""Build the Group 4 Detailed Design .docx (cover, low-level ERD, data dictionary, wireframes, mockups)."""
import sys
from pathlib import Path
from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(sys.argv[1])
IMG = ROOT / "images"
OUT = ROOT / "Group4DetailedDesign.docx"
FIGMA = "https://www.figma.com/design/FhseSRQMEQSc8fl4fl52QW"

INK = RGBColor(0x09, 0x09, 0x0B)
MUTED = RGBColor(0x52, 0x52, 0x5B)

doc = Document()
st = doc.styles["Normal"]
st.font.name = "Arial"
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn("w:eastAsia"), "Arial")
for name, size in (("Heading 1", 18), ("Heading 2", 13.5), ("Heading 3", 11.5)):
    h = doc.styles[name]
    h.font.name = "Arial"
    h.font.size = Pt(size)
    h.font.bold = True
    h.font.color.rgb = INK
    h.element.rPr.rFonts.set(qn("w:eastAsia"), "Arial")


def shade(cell, hex_fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tcPr.append(shd)


def set_cell(cell, text, bold=False, size=9, color=None, mono=False):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(text)
    r.bold = bold
    r.font.size = Pt(size)
    if mono:
        r.font.name = "Courier New"
    if color:
        r.font.color.rgb = color


def fix_grid(t, widths):
    """Fixed layout + explicit grid so Word, LibreOffice and Google Docs all honor column widths."""
    tblPr = t._tbl.tblPr
    lay = OxmlElement("w:tblLayout")
    lay.set(qn("w:type"), "fixed")
    tblPr.append(lay)
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:w"), str(int(sum(widths) * 1440)))
    tblW.set(qn("w:type"), "dxa")
    grid = t._tbl.tblGrid
    for gc, w in zip(grid.findall(qn("w:gridCol")), widths):
        gc.set(qn("w:w"), str(int(w * 1440)))
    for row in t.rows:
        for c, w in zip(row.cells, widths):
            c.width = Inches(w)


def table(rows, widths, header=True, size=9, mono_cols=()):
    t = doc.add_table(rows=len(rows), cols=len(rows[0]))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.width = Inches(widths[j])
            is_head = header and i == 0
            set_cell(c, val, bold=is_head, size=size, mono=(j in mono_cols and not is_head))
            if is_head:
                shade(c, "E4E4E7")
    fix_grid(t, widths)
    if header:  # repeat header row across pages
        trPr = t.rows[0]._tr.get_or_add_trPr()
        el = OxmlElement("w:tblHeader")
        el.set(qn("w:val"), "true")
        trPr.append(el)
    return t


def para(text="", size=None, bold=False, color=None, align=None, after=6, italic=False):
    p = doc.add_paragraph()
    if text:
        r = p.add_run(text)
        r.bold = bold
        r.italic = italic
        if size:
            r.font.size = Pt(size)
        if color:
            r.font.color.rgb = color
    if align:
        p.alignment = align
    p.paragraph_format.space_after = Pt(after)
    return p


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.add_run(text)
    p.paragraph_format.space_after = Pt(2)
    return p


def landscape_section():
    s = doc.add_section(WD_SECTION.NEW_PAGE)
    s.orientation = WD_ORIENT.LANDSCAPE
    s.page_width, s.page_height = Inches(11), Inches(8.5)
    for side in ("left_margin", "right_margin"):
        setattr(s, side, Inches(0.75))
    s.top_margin = s.bottom_margin = Inches(0.7)
    return s


# ---------------------------------------------------------------- cover (portrait)
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.left_margin = sec.right_margin = Inches(1)
sec.top_margin = sec.bottom_margin = Inches(0.9)

para(after=60)
para("DETAILED DESIGN", size=34, bold=True, color=INK, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
para("Daisy Light Control System", size=18, color=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER, after=36)

cover = [
    ("Property", "Details"),
    ("Project", "Daisy Light Control System (Lighting Control System scenario)"),
    ("Company / Group", "Daisy Innovations (Group 4)"),
    ("Group Members", "Yunting Chen\nEric Nguyen\nJackson Bryden\nLe Quynh Anh Nguyen"),
    ("Date", "November 12, 2026"),
    ("Contents", "Detailed / low-level ER diagram · Database dictionary · Wireframes · Mockups"),
]
table(cover, [1.8, 4.7], size=11)
para(after=18)

doc.add_heading("AI Disclosure", level=2)
para(
    "The entities, attributes, relationships and use cases in this document come from the team's "
    "Architectural Design. AI tools (Anthropic's Claude, working through the Figma and Google Drive "
    "integrations) were used to turn that model into the low-level ER diagram and database dictionary "
    "(data types, keys and constraints), to draft the wireframes and mockups in Figma from our use cases "
    "and state diagram, and to lay out this document. The team reviewed and edited the AI-generated "
    "content and is responsible for the final design.",
    after=4,
)

# ---------------------------------------------------------------- ERD (landscape)
landscape_section()
doc.add_heading("1. Detailed / Low-Level ER Diagram", level=1)
para(
    "The high-level ER diagram from the Architectural Design is mapped to nine PostgreSQL tables. "
    "Each many-to-many relationship becomes a junction table with a composite primary key "
    "(SCENE_ASSIGNMENT, SCENE_LOAD, LIGHT_GROUP_LOAD). Every primary key (PK), foreign key (FK) and "
    "unique key (UK) is marked; crow's-foot symbols show cardinality.",
    after=6,
)
doc.add_picture(str(IMG / "erd.png"), width=Inches(8.9))
doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
para(f"Source: Figma, page \"ER Diagram\" ({FIGMA})", size=8.5, color=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_heading("Relationships and foreign keys", level=2)
rels = [
    ("Relationship (ERD)", "Parent → Child", "Cardinality", "Foreign key", "On delete of parent"),
    ("Designer creates Scene", "DESIGNER → SCENE", "1 : 0..N", "SCENE.DesignerID", "Cascade (designer's scenes removed)"),
    ("Scene assigned to Client", "SCENE → SCENE_ASSIGNMENT ← CLIENT", "M : N", "SCENE_ASSIGNMENT.SceneID, .ClientID", "Cascade (assignment rows removed)"),
    ("Scene has Light Group", "SCENE → LIGHT_GROUP", "1 : 0..N", "LIGHT_GROUP.SceneID", "Cascade"),
    ("Scene includes Load", "SCENE → SCENE_LOAD ← LOAD", "M : N", "SCENE_LOAD.SceneID, .LoadID", "Cascade"),
    ("Light Group groups Load", "LIGHT_GROUP → LIGHT_GROUP_LOAD ← SCENE_LOAD", "M : N", "LIGHT_GROUP_LOAD (GroupID, SceneID), (SceneID, LoadID)", "Cascade (loads stay in the scene)"),
    ("Client owns Hue Bridge", "CLIENT → HUE_BRIDGE", "1 : 0..1", "HUE_BRIDGE.ClientID (UNIQUE)", "Cascade"),
    ("Load controlled by Hue Bridge", "HUE_BRIDGE → LOAD", "1 : 0..N", "LOAD.BridgeID", "Cascade"),
]
table(rels, [2.0, 2.6, 0.9, 2.2, 1.8], size=9)

doc.add_heading("Design notes", level=2)
for b in [
    "Scene names are unique per designer: UNIQUE (DesignerID, SceneName). Group names are unique per scene, and Hue device IDs are unique per bridge (shown as UK*).",
    "All On and All Off are stored as SCENE rows with IsDefault = TRUE, created for each designer. The app blocks editing and deleting them, and blocks editing or deleting any scene with IsLocked = TRUE.",
    "SCENE_LOAD.Color and .Brightness are NULL when the load uses its light group's setting. A non-NULL value overrides the group (UC-6, UC-7).",
    "Transition time is stored per client per scene in SCENE_ASSIGNMENT.TransitionTime (0–600 seconds, default 2), as the Architectural Design requires (UC-4).",
    "SCENE.PreviousVersion keeps a JSON snapshot of the last saved version, so Undo can restore it after a save (UC-11). One-step undo before saving lives only in the editor and is not stored.",
    "HUE_BRIDGE.HueAppKey stores the application key the bridge issues when its link button is pressed. The app needs it to call the Hue API, and it is encrypted at rest.",
    "LIGHT_GROUP_LOAD carries SceneID so the database itself guarantees a grouped load is in the group's scene: composite FKs point to LIGHT_GROUP (GroupID, SceneID) and SCENE_LOAD (SceneID, LoadID). UNIQUE (SceneID, LoadID) allows at most one group per load in a scene, so the inherited color is never ambiguous. Removing a load from a scene removes its group membership too.",
    "Scene names are unique per designer, so the client's Home screen shows the designer's name when a client has scenes from more than one designer.",
    "Undo after save runs in one transaction: it swaps the current version with PreviousVersion and skips any load that is no longer on the bridge.",
    "Bridge sync upserts loads on (BridgeID, HueDeviceID) instead of deleting and re-creating them, so re-pairing a bridge does not remove loads from saved scenes.",
]:
    bullet(b)

# ---------------------------------------------------------------- data dictionary
doc.add_page_break()
doc.add_heading("2. Database Dictionary", level=1)
para(
    "Target DBMS: PostgreSQL. All IDs are INT GENERATED ALWAYS AS IDENTITY. TIMESTAMPTZ values are "
    "stored in UTC. Colors are 7-character hex strings (#RRGGBB) checked with "
    "CHECK (col ~ '^#[0-9A-Fa-f]{6}$'). Key column: PK primary key, FK foreign key, UK unique.",
    after=8,
)
H = ("Column", "Data type", "Key", "Null", "Default", "Constraints / description")
W = [1.55, 1.55, 0.6, 0.5, 0.95, 4.35]

DD = [
    ("DESIGNER", "A lighting designer. Signs in with Google, creates scenes and assigns them to clients.", [
        ("DesignerID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("GoogleID", "VARCHAR(255)", "UK", "No", "—", "Google account subject ID returned at sign-in; matches the user on later logins (UC-1)."),
        ("Email", "VARCHAR(254)", "UK", "No", "—", "Google account email; CHECK (Email = lower(Email))."),
        ("FirstName", "VARCHAR(50)", "", "No", "—", "From the Google profile."),
        ("MiddleName", "VARCHAR(50)", "", "Yes", "NULL", "Optional."),
        ("LastName", "VARCHAR(50)", "", "No", "—", "From the Google profile."),
        ("Avatar", "VARCHAR(2048)", "", "Yes", "NULL", "URL of the Google profile photo."),
        ("AccountCreationDate", "TIMESTAMPTZ", "", "No", "now()", "Time of first sign-in."),
        ("LastLoginDate", "TIMESTAMPTZ", "", "Yes", "NULL", "Updated on every successful sign-in."),
    ]),
    ("CLIENT", "A client (home or business owner) who operates the scenes assigned to them. Designers find clients by Google email (UC-12).", [
        ("ClientID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("GoogleID", "VARCHAR(255)", "UK", "No", "—", "Google account subject ID."),
        ("Email", "VARCHAR(254)", "UK", "No", "—", "Google account email; CHECK (Email = lower(Email)). Used to search for the client."),
        ("FirstName", "VARCHAR(50)", "", "No", "—", "From the Google profile."),
        ("MiddleName", "VARCHAR(50)", "", "Yes", "NULL", "Optional."),
        ("LastName", "VARCHAR(50)", "", "No", "—", "From the Google profile."),
        ("Avatar", "VARCHAR(2048)", "", "Yes", "NULL", "URL of the Google profile photo."),
        ("AccountCreationDate", "TIMESTAMPTZ", "", "No", "now()", "Time of first sign-in."),
        ("LastLoginDate", "TIMESTAMPTZ", "", "Yes", "NULL", "Updated on every successful sign-in."),
    ]),
    ("SCENE", "A named lighting configuration (a zone, area or place) created by one designer.", [
        ("SceneID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("DesignerID", "INT", "FK", "No", "—", "References DESIGNER(DesignerID) ON DELETE CASCADE. The designer who created the scene."),
        ("SceneName", "VARCHAR(100)", "UK*", "No", "—", "UNIQUE (DesignerID, SceneName); CHECK (btrim(SceneName) <> ''). Checked again on every save (UC-10)."),
        ("Description", "VARCHAR(500)", "", "Yes", "NULL", "Optional description shown on scene cards."),
        ("IsDefault", "BOOLEAN", "", "No", "FALSE", "TRUE for the built-in All On / All Off scenes, which cannot be edited or deleted."),
        ("IsLocked", "BOOLEAN", "", "No", "FALSE", "A locked scene must be unlocked before it can be edited or deleted."),
        ("CreatedDate", "TIMESTAMPTZ", "", "No", "now()", "When the scene was created."),
        ("LastModifiedDate", "TIMESTAMPTZ", "", "No", "now()", "Set on every save."),
        ("PreviousVersion", "JSONB", "", "Yes", "NULL", "Snapshot of the previous saved version (loads, groups, settings) for Undo after save (UC-11)."),
    ]),
    ("SCENE_ASSIGNMENT", "Junction table for Scene ‘Assigned To’ Client (M:N). Holds the settings each client keeps for a scene.", [
        ("SceneID", "INT", "PK, FK", "No", "—", "References SCENE(SceneID) ON DELETE CASCADE."),
        ("ClientID", "INT", "PK, FK", "No", "—", "References CLIENT(ClientID) ON DELETE CASCADE."),
        ("AssignedDate", "TIMESTAMPTZ", "", "No", "now()", "When the designer assigned the scene (UC-13)."),
        ("TransitionTime", "SMALLINT", "", "No", "2", "Fade time in seconds; CHECK (TransitionTime BETWEEN 0 AND 600) (UC-4)."),
        ("IsFavorite", "BOOLEAN", "", "No", "FALSE", "Client has pinned the scene as a favorite."),
    ]),
    ("LIGHT_GROUP", "A named set of loads inside one scene that share one color and brightness (‘load group’, UC-9).", [
        ("GroupID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("SceneID", "INT", "FK", "No", "—", "References SCENE(SceneID) ON DELETE CASCADE (Scene ‘Has’ Light Group)."),
        ("GroupName", "VARCHAR(100)", "UK*", "No", "—", "UNIQUE (SceneID, GroupName); also UNIQUE (GroupID, SceneID) as the target of LIGHT_GROUP_LOAD's composite FK."),
        ("GroupColor", "CHAR(7)", "", "No", "'#FFF7E8'", "CHECK (GroupColor ~ '^#[0-9A-Fa-f]{6}$'). Applied to member loads; default near-white."),
        ("GroupBrightness", "SMALLINT", "", "No", "100", "Percent; CHECK (GroupBrightness BETWEEN 0 AND 100)."),
    ]),
    ("SCENE_LOAD", "Junction table for Scene ‘Includes’ Load (M:N). Stores each load's setting within a scene.", [
        ("SceneID", "INT", "PK, FK", "No", "—", "References SCENE(SceneID) ON DELETE CASCADE."),
        ("LoadID", "INT", "PK, FK", "No", "—", "References LOAD(LoadID) ON DELETE CASCADE."),
        ("Color", "CHAR(7)", "", "Yes", "NULL", "CHECK (Color ~ '^#[0-9A-Fa-f]{6}$'). NULL = use the light group's color (near-white if the load has no group)."),
        ("Brightness", "SMALLINT", "", "Yes", "NULL", "CHECK (Brightness BETWEEN 0 AND 100). NULL = use the light group's brightness."),
        ("IsOn", "BOOLEAN", "", "No", "TRUE", "FALSE keeps the load in the scene with its light off (UC-7)."),
    ]),
    ("LIGHT_GROUP_LOAD", "Junction table for Light Group ‘Groups’ Load (M:N). SceneID ties each membership to a load that is already in the group's scene.", [
        ("GroupID", "INT", "PK, FK", "No", "—", "With SceneID: FK (GroupID, SceneID) → LIGHT_GROUP(GroupID, SceneID) ON DELETE CASCADE. Deleting a group keeps its loads in the scene."),
        ("LoadID", "INT", "PK, FK", "No", "—", "With SceneID: FK (SceneID, LoadID) → SCENE_LOAD(SceneID, LoadID) ON DELETE CASCADE."),
        ("SceneID", "INT", "FK", "No", "—", "Scene of the group and load. UNIQUE (SceneID, LoadID): a load is in at most one group per scene."),
    ]),
    ("LOAD", "A single light (Hue device) reached through a Hue Bridge.", [
        ("LoadID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("BridgeID", "INT", "FK", "No", "—", "References HUE_BRIDGE(BridgeID) ON DELETE CASCADE (Load ‘Controlled By’ Hue Bridge)."),
        ("HueDeviceID", "VARCHAR(64)", "UK*", "No", "—", "Light ID from the Hue API; UNIQUE (BridgeID, HueDeviceID)."),
        ("LoadName", "VARCHAR(100)", "", "No", "—", "Display name, synced from the Hue app."),
    ]),
    ("HUE_BRIDGE", "The client's Philips Hue Bridge (Client ‘Owns’ Hue Bridge, 1:1).", [
        ("BridgeID", "INT", "PK", "No", "identity", "Surrogate key."),
        ("ClientID", "INT", "FK, UK", "No", "—", "References CLIENT(ClientID) ON DELETE CASCADE. UNIQUE enforces one bridge per client."),
        ("BridgeAddress", "VARCHAR(255)", "", "No", "—", "IP address or host name of the bridge on the client's network."),
        ("ConnectionStatus", "VARCHAR(20)", "", "No", "'Connecting'", "CHECK IN ('Connecting', 'Connected', 'Unreachable'); drives the Connecting / Error states."),
        ("LastErrorMessage", "VARCHAR(500)", "", "Yes", "NULL", "Last Hue API error, shown to the client in the Error state."),
        ("LastSyncDate", "TIMESTAMPTZ", "", "Yes", "NULL", "Last time the list of loads was synced from the bridge."),
        ("HueAppKey", "VARCHAR(64)", "", "Yes", "NULL", "Application key issued by the bridge (link button); encrypted at rest. NULL until paired."),
    ]),
]
for i, (name, desc, cols) in enumerate(DD, 1):
    doc.add_heading(f"2.{i} {name}", level=2)
    para(desc, after=4)
    table([H] + list(cols), W, size=8.5, mono_cols=(0, 1))
    para(after=4)

# ---------------------------------------------------------------- wireframes & mockups
IPAD = [
    ("M1", "Login (iPad)", "UC-1 Login with Google Account. One sign-in for both roles; the account's role opens Design mode or Operation mode."),
    ("M2", "Designer – Scene List", "Home screen of Design mode (UC-5, UC-10, UC-13). Each card shows the scene's colors, loads, groups and clients. Built-in and locked scenes disable Edit and Delete."),
    ("M3", "Designer – Scene Editor", "UC-5 to UC-11. Loads list (add, remove, on/off), load groups with one color and brightness, and an inspector for a single load (RGB color, brightness, group override). Undo, Lock and Save are in the toolbar; edits preview on the real lights."),
    ("M4", "Designer – Assign Scenes to Client", "UC-12 Choose Client and UC-13 Assign Scene(s). Find a client by Google email, review current assignments, and multi-select saved scenes to add."),
    ("M5", "Designer – Delete Scene Confirmation", "UC-10 Delete. The dialog names the clients who will lose the scene; Cancel leaves everything unchanged."),
]
PHONE = [
    ("P1", "Login", "UC-1 on the client's phone."),
    ("P2", "Home", "UC-2 Select a Scene. All On / All Off, assigned scenes, favorites, active scene, Hue Bridge status."),
    ("P3", "Scene Detail", "UC-3 Activate / Deactivate and UC-4 Set Transition Time (0–600 s, default 2 s)."),
    ("P4", "Transitioning", "Transition state while the bridge fades the lights; another scene can be chosen."),
    ("P5", "Bridge Error", "Error state: bridge unreachable or Hue API call failed. No auto-retry; Try again reconnects."),
]


def ipad_pages(prefix):
    for code, title, cap in IPAD:
        doc.add_heading(f"{code} · {title}", level=3)
        doc.add_picture(str(IMG / f"{prefix}-{code}.png"), width=Inches(7.4))
        doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
        para(cap, size=9.5, color=MUTED, after=0)
        if code != IPAD[-1][0]:
            doc.add_page_break()


def phone_page(prefix):
    t = doc.add_table(rows=3, cols=5)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for j, (code, title, cap) in enumerate(PHONE):
        c0, c1, c2 = t.cell(0, j), t.cell(1, j), t.cell(2, j)
        for c in (c0, c1, c2):
            c.width = Inches(1.9)
        set_cell(c0, f"{code} · {title}", bold=True, size=9.5)
        c1.paragraphs[0].add_run().add_picture(str(IMG / f"{prefix}-{code}.png"), width=Inches(1.75))
        c1.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_cell(c2, cap, size=8, color=MUTED)
    fix_grid(t, [1.9] * 5)


doc.add_page_break()
doc.add_heading("3. Wireframes and Mockups", level=1)
para(
    "The designer's Design mode is laid out for an iPad in landscape (11-inch, 1180 × 820 pt) because scene "
    "editing needs a loads list, groups and a color inspector side by side. The client's Operation mode is "
    "laid out for an iPhone (iPhone 16 Pro, 402 × 874 pt) because clients switch scenes from their phone. "
    "Each screen maps to the use cases and states in the Architectural Design.",
    after=4,
)
for b in [
    "Wireframes (3.1) are grayscale low-fidelity layouts. Mockups (3.2) apply the visual design.",
    "Visual system: Geist typeface; neutral shadcn-style color tokens with an amber accent for light; every touch target at least 44 pt; color is never the only signal (badges and icons carry text).",
    f"All frames, components and color variables are in the Figma file: {FIGMA} (pages: ER Diagram, Wireframes, Mockups, Components).",
]:
    bullet(b)

doc.add_heading("Screen inventory", level=2)
inv = [("ID", "Screen", "Device", "Use cases / states")]
inv += [(c, t, "iPad", cap.split(".")[0]) for c, t, cap in IPAD]
inv += [(c, t, "iPhone", cap.split(".")[0]) for c, t, cap in PHONE]
table(inv, [0.5, 2.6, 0.8, 5.5], size=9)

for prefix, num, label in (("wire", "3.1", "Wireframes"), ("mock", "3.2", "Mockups")):
    doc.add_page_break()
    doc.add_heading(f"{num} {label} – Design mode (iPad)", level=2)
    ipad_pages(prefix)
    doc.add_page_break()
    doc.add_heading(f"{num} {label} – Operation mode (iPhone)", level=2)
    phone_page(prefix)

doc.save(OUT)
print(OUT)
