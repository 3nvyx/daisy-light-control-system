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


def table(rows, widths, header=True, size=9, mono_cols=(), bold_cols=(), keep_together=False):
    t = doc.add_table(rows=len(rows), cols=len(rows[0]))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.width = Inches(widths[j])
            is_head = header and i == 0
            set_cell(c, val, bold=is_head or j in bold_cols, size=size, mono=(j in mono_cols and not is_head))
            if is_head:
                shade(c, "E4E4E7")
            if keep_together and i < len(rows) - 1:
                c.paragraphs[0].paragraph_format.keep_with_next = True
        cant = OxmlElement("w:cantSplit")
        t.rows[i]._tr.get_or_add_trPr().append(cant)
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
    "The high-level (conceptual) ER diagram from the Architectural Design is turned into nine relational tables "
    "(logical design) with PostgreSQL data types (physical design). Each box is one table: the entity name is in "
    "the header, the primary-key columns are in the top section (underlined), and the other columns are below. "
    "The left column marks keys: PK primary key, FKn foreign key n. Required (NOT NULL) "
    "columns are bold and optional ones are grey. Crow's-foot ends show cardinality; solid lines are identifying "
    "relationships (the parent's key is part of the child's PK) and dashed lines are non-identifying.",
    after=6,
)
doc.add_picture(str(IMG / "erd.png"), width=Inches(9.3))
doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
para(f"Source: Figma, page \"ER Diagram\" ({FIGMA})", size=8.5, color=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_heading("Relationships, foreign keys and mapping rules", level=2)
rels = [
    ("Relationship (label in ERD)", "Parent → Child", "Cardinality", "Type", "Foreign key in child", "Mapping rule applied"),
    ("DESIGNER creates SCENE", "DESIGNER → SCENE", "1 : 0..N", "Non-identifying", "SCENE.DesignerID (FK1)", "1:N: FK goes on the many side"),
    ("SCENE assigned in SCENE_ASSIGNMENT", "SCENE → SCENE_ASSIGNMENT", "1 : 0..N", "Identifying", "SCENE_ASSIGNMENT.SceneID (FK1)", "Scene–Client is M:N with its own attributes, so it becomes a junction table"),
    ("CLIENT receives SCENE_ASSIGNMENT", "CLIENT → SCENE_ASSIGNMENT", "1 : 0..N", "Identifying", "SCENE_ASSIGNMENT.ClientID (FK2)", "Second side of the same junction table"),
    ("SCENE has LIGHT_GROUP", "SCENE → LIGHT_GROUP", "1 : 0..N", "Non-identifying", "LIGHT_GROUP.SceneID (FK1)", "1:N: FK goes on the many side"),
    ("SCENE includes SCENE_LOAD", "SCENE → SCENE_LOAD", "1 : 0..N", "Identifying", "SCENE_LOAD.SceneID (FK1)", "Scene–Load is M:N with attributes, so it becomes a junction table"),
    ("LOAD used in SCENE_LOAD", "LOAD → SCENE_LOAD", "1 : 0..N", "Identifying", "SCENE_LOAD.LoadID (FK2)", "Second side of the same junction table"),
    ("LIGHT_GROUP groups LIGHT_GROUP_LOAD", "LIGHT_GROUP → LIGHT_GROUP_LOAD", "1 : 0..N", "Non-identifying", "LIGHT_GROUP_LOAD (GroupID, SceneID) (FK1)", "Group–Load is M:N across scenes, so it becomes a junction table; GroupID is not in the PK"),
    ("SCENE_LOAD grouped in LIGHT_GROUP_LOAD", "SCENE_LOAD → LIGHT_GROUP_LOAD", "1 : 0..1", "Identifying", "LIGHT_GROUP_LOAD (SceneID, LoadID) (FK2 = PK)", "PK (SceneID, LoadID): a load in a scene joins at most one group"),
    ("CLIENT owns HUE_BRIDGE", "CLIENT → HUE_BRIDGE", "1 : 0..1", "Non-identifying", "HUE_BRIDGE.ClientID (FK1)", "1:1: FK on HUE_BRIDGE, the side that always participates; UNIQUE (ClientID) keeps it 1:1"),
    ("HUE_BRIDGE controls LOAD", "HUE_BRIDGE → LOAD", "1 : 0..N", "Non-identifying", "LOAD.BridgeID (FK1)", "1:N: FK goes on the many side"),
]
table(rels, [2.0, 1.95, 0.85, 1.0, 1.85, 1.85], size=8.5)

doc.add_heading("Design notes", level=2)
for b in [
    "Every foreign key is ON DELETE CASCADE, so deleting a parent removes its dependent rows (for example, deleting a scene removes its assignments, loads and groups).",
    "All On and All Off are stored as SCENE rows with IsDefault = TRUE, created for each designer. The app blocks editing and deleting them, and blocks editing or deleting any scene with IsLocked = TRUE.",
    "SCENE_LOAD.Color and .Brightness are NULL when the load uses its light group's setting. A non-NULL value overrides the group (UC-6, UC-7).",
    "Transition time is stored per client per scene in SCENE_ASSIGNMENT.TransitionTime (0–600 seconds, default 2), as the Architectural Design requires (UC-4).",
    "SCENE.PreviousVersion keeps a JSON snapshot of the last saved version so Undo can restore it after a save (UC-11). Undo runs in one transaction and skips any load that is no longer on the bridge.",
    "LIGHT_GROUP_LOAD carries SceneID so the database guarantees a grouped load is in the group's scene (FK1 to LIGHT_GROUP, FK2 to SCENE_LOAD). Its PK (SceneID, LoadID) allows at most one group per load in a scene, so the inherited color is never ambiguous.",
    "Bridge sync upserts loads on UNIQUE (BridgeID, HueDeviceID) instead of deleting and re-creating them, so re-pairing a bridge does not remove loads from saved scenes.",
]:
    bullet(b)

# ---------------------------------------------------------------- data dictionary
doc.add_heading("2. Database Dictionary", level=1).paragraph_format.page_break_before = True
para(
    "Produced during physical database design. DBMS: PostgreSQL, UTF-8 encoding. There is one table per entity, and "
    "each row is one field (column). Column meanings:",
    after=4,
)
for b in [
    "Primary and foreign keys are shown in the ERD (section 1). Foreign-key and unique rules are listed under Acceptable values / validation.",
    "Size: the maximum number of characters for text types, or the storage size in bytes (B) for fixed-size types.",
    "Req: Y when the app must supply a value on insert. N when the value is generated (identity), has a default, or is optional.",
    "Null: Y when the column accepts NULL.",
    "Acceptable values / validation: the allowed range and the database CHECK, UNIQUE or FOREIGN KEY rule that enforces it.",
    "Every ID is INT GENERATED ALWAYS AS IDENTITY. Timestamps are TIMESTAMPTZ stored in UTC. Colors are #RRGGBB hex strings.",
]:
    bullet(b)
para(after=4)

H = ("Field name", "Data type", "Size", "Data format", "Req", "Null",
     "Acceptable values / validation", "Description", "Example")
W = [1.3, 0.92, 0.52, 0.9, 0.4, 0.4, 1.88, 2.18, 1.0]
TS = "YYYY-MM-DD hh:mm:ss+00"
ID_RULE = "1 – 2,147,483,647; generated by the database"


def person(entity, idcol, who, ex):
    first, last, email, gid, rid = ex
    return [
        (idcol, "INT", "4 B", "Integer", "PK", "N", "N", "identity", ID_RULE, f"Unique ID of the {who}.", rid),
        ("GoogleID", "VARCHAR", "255", "Digit string", "", "Y", "N", "—", "UNIQUE; value returned by Google", "Google account subject ID; matches the user on later sign-ins (UC-1).", gid),
        ("Email", "VARCHAR", "254", "name@domain, lowercase", "", "Y", "N", "—", "UNIQUE; CHECK (Email = lower(Email))", "Google account email" + ("; used to search for the client (UC-12)." if entity == "CLIENT" else "."), email),
        ("FirstName", "VARCHAR", "50", "Text", "", "Y", "N", "—", "1–50 characters", "First name from the Google profile.", first),
        ("MiddleName", "VARCHAR", "50", "Text", "", "N", "Y", "NULL", "0–50 characters", "Optional middle name.", "—"),
        ("LastName", "VARCHAR", "50", "Text", "", "Y", "N", "—", "1–50 characters", "Last name from the Google profile.", last),
        ("Avatar", "VARCHAR", "2048", "https:// URL", "", "N", "Y", "NULL", "Valid https URL", "Google profile photo.", "https://lh3.googleusercontent.com/a/ACg8ocJx"),
        ("AccountCreationDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "N", "now()", "Valid timestamp", "Time of first sign-in.", "2026-10-05 14:32:10+00"),
        ("LastLoginDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "Y", "NULL", "≥ AccountCreationDate (set by app)", "Updated on every successful sign-in.", "2026-11-10 09:15:42+00"),
    ]


DD = [
    ("DESIGNER", "A lighting designer. Signs in with Google, creates scenes and assigns them to clients.",
     person("DESIGNER", "DesignerID", "designer", ("Jane", "Lee", "jane.lee@gmail.com", "109876543210987654321", "1024"))),
    ("CLIENT", "A client (home or business owner) who operates the scenes assigned to them.",
     person("CLIENT", "ClientID", "client", ("Sam", "Patel", "sam.patel@gmail.com", "114455667788990011223", "2048"))),
    ("SCENE", "A named lighting configuration (a zone, area or place) created by one designer.", [
        ("SceneID", "INT", "4 B", "Integer", "PK", "N", "N", "identity", ID_RULE, "Unique ID of the scene.", "5012"),
        ("DesignerID", "INT", "4 B", "Integer", "FK1", "Y", "N", "—", "Must exist in DESIGNER.DesignerID", "Designer who created the scene.", "1024"),
        ("SceneName", "VARCHAR", "100", "Text", "", "Y", "N", "—", "1–100 characters, not blank; UNIQUE (DesignerID, SceneName)", "Scene name; checked again on every save (UC-10).", "Living Room Evening"),
        ("Description", "VARCHAR", "500", "Text", "", "N", "Y", "NULL", "0–500 characters", "Optional note shown on scene cards.", "Warm, dim light for movies"),
        ("IsDefault", "BOOLEAN", "1 B", "TRUE / FALSE", "", "N", "N", "FALSE", "TRUE | FALSE", "TRUE for the built-in All On / All Off scenes, which cannot be edited or deleted.", "FALSE"),
        ("IsLocked", "BOOLEAN", "1 B", "TRUE / FALSE", "", "N", "N", "FALSE", "TRUE | FALSE", "A locked scene must be unlocked before it can be edited or deleted.", "FALSE"),
        ("CreatedDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "N", "now()", "Valid timestamp", "When the scene was created.", "2026-10-12 18:04:55+00"),
        ("LastModifiedDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "N", "now()", "≥ CreatedDate (set by app)", "Set on every save.", "2026-11-02 20:11:03+00"),
        ("PreviousVersion", "JSONB", "Varies", "JSON object", "", "N", "Y", "NULL", "Valid JSON: {loads, groups, settings}", "Snapshot of the previous saved version for Undo after save (UC-11).", "{\"loads\":[{\"id\":77,\"on\":true}], \"groups\":[]}"),
    ]),
    ("SCENE_ASSIGNMENT", "Junction table for the M:N relationship Scene ‘assigned to’ Client. Holds the settings each client keeps for a scene.", [
        ("SceneID", "INT", "4 B", "Integer", "PK, FK1", "Y", "N", "—", "Must exist in SCENE.SceneID", "Scene being assigned.", "5012"),
        ("ClientID", "INT", "4 B", "Integer", "PK, FK2", "Y", "N", "—", "Must exist in CLIENT.ClientID; (SceneID, ClientID) unique as PK", "Client who receives the scene.", "2048"),
        ("AssignedDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "N", "now()", "Valid timestamp", "When the designer assigned the scene (UC-13).", "2026-10-20 16:45:00+00"),
        ("TransitionTime", "SMALLINT", "2 B", "NNN (seconds)", "", "N", "N", "2", "0–600; CHECK (TransitionTime BETWEEN 0 AND 600)", "Fade time in seconds this client uses for the scene (UC-4).", "5"),
        ("IsFavorite", "BOOLEAN", "1 B", "TRUE / FALSE", "", "N", "N", "FALSE", "TRUE | FALSE", "Client has pinned the scene as a favorite.", "TRUE"),
    ]),
    ("LIGHT_GROUP", "A named set of loads inside one scene that share one color and brightness (‘load group’, UC-9).", [
        ("GroupID", "INT", "4 B", "Integer", "PK", "N", "N", "identity", ID_RULE + "; UNIQUE (GroupID, SceneID) is the target of LIGHT_GROUP_LOAD FK1", "Unique ID of the group.", "301"),
        ("SceneID", "INT", "4 B", "Integer", "FK1", "Y", "N", "—", "Must exist in SCENE.SceneID", "Scene the group belongs to.", "5012"),
        ("GroupName", "VARCHAR", "100", "Text", "", "Y", "N", "—", "1–100 characters; UNIQUE (SceneID, GroupName)", "Group name shown in the editor.", "Ceiling cans"),
        ("GroupColor", "CHAR", "7", "#RRGGBB", "", "N", "N", "'#FFF7E8'", "CHECK (GroupColor ~ '^#[0-9A-Fa-f]{6}$')", "Color applied to the group's loads (default near-white).", "#FFB46B"),
        ("GroupBrightness", "SMALLINT", "2 B", "NNN (%)", "", "N", "N", "100", "0–100; CHECK (GroupBrightness BETWEEN 0 AND 100)", "Brightness applied to the group's loads, in percent.", "65"),
    ]),
    ("SCENE_LOAD", "Junction table for the M:N relationship Scene ‘includes’ Load. Stores each load's setting within a scene.", [
        ("SceneID", "INT", "4 B", "Integer", "PK, FK1", "Y", "N", "—", "Must exist in SCENE.SceneID", "Scene that includes the load.", "5012"),
        ("LoadID", "INT", "4 B", "Integer", "PK, FK2", "Y", "N", "—", "Must exist in LOAD.LoadID", "Load included in the scene.", "77"),
        ("Color", "CHAR", "7", "#RRGGBB", "", "N", "Y", "NULL", "NULL or CHECK (Color ~ '^#[0-9A-Fa-f]{6}$')", "Per-load color; NULL = use the group's color, or near-white with no group (UC-6).", "#FF8A3D"),
        ("Brightness", "SMALLINT", "2 B", "NNN (%)", "", "N", "Y", "NULL", "NULL or 0–100; CHECK (Brightness BETWEEN 0 AND 100)", "Per-load brightness; NULL = use the group's brightness (UC-7).", "40"),
        ("IsOn", "BOOLEAN", "1 B", "TRUE / FALSE", "", "N", "N", "TRUE", "TRUE | FALSE", "FALSE keeps the load in the scene with its light off (UC-7).", "TRUE"),
    ]),
    ("LIGHT_GROUP_LOAD", "Junction table for the M:N relationship Light Group ‘groups’ Load (a load can be in a different group in each scene). Its PK is the SCENE_LOAD key, so each load in a scene has at most one group.", [
        ("SceneID", "INT", "4 B", "Integer", "PK, FK1, FK2", "Y", "N", "—", "Same scene as the group and the load; (SceneID, LoadID) unique as PK", "Scene of the group and the load.", "5012"),
        ("LoadID", "INT", "4 B", "Integer", "PK, FK2", "Y", "N", "—", "With SceneID, must exist in SCENE_LOAD (SceneID, LoadID)", "Load that is grouped.", "77"),
        ("GroupID", "INT", "4 B", "Integer", "FK1", "Y", "N", "—", "With SceneID, must exist in LIGHT_GROUP (GroupID, SceneID)", "Group the load belongs to. Deleting a group keeps its loads in the scene.", "301"),
    ]),
    ("LOAD", "A single light (Hue device) reached through a Hue Bridge.", [
        ("LoadID", "INT", "4 B", "Integer", "PK", "N", "N", "identity", ID_RULE, "Unique ID of the load.", "77"),
        ("BridgeID", "INT", "4 B", "Integer", "FK1", "Y", "N", "—", "Must exist in HUE_BRIDGE.BridgeID", "Bridge that controls the load.", "12"),
        ("HueDeviceID", "VARCHAR", "64", "UUID (Hue API v2)", "", "Y", "N", "—", "UNIQUE (BridgeID, HueDeviceID)", "Light ID from the Hue API, used to send commands.", "3f2a9c1e-8b7d-4e21-9a55-0c6d7e8f9a10"),
        ("LoadName", "VARCHAR", "100", "Text", "", "Y", "N", "—", "1–100 characters", "Display name, synced from the Hue app.", "Kitchen Pendant 1"),
    ]),
    ("HUE_BRIDGE", "The client's Philips Hue Bridge (Client ‘owns’ Hue Bridge, 1:1).", [
        ("BridgeID", "INT", "4 B", "Integer", "PK", "N", "N", "identity", ID_RULE, "Unique ID of the bridge.", "12"),
        ("ClientID", "INT", "4 B", "Integer", "FK1", "Y", "N", "—", "Must exist in CLIENT.ClientID; UNIQUE, so one bridge per client", "Client who owns the bridge.", "2048"),
        ("BridgeAddress", "VARCHAR", "255", "IPv4 or host name", "", "Y", "N", "—", "Non-empty; IPv4 address or host name (checked by the app)", "Address the app uses to reach the bridge.", "192.168.1.42"),
        ("ConnectionStatus", "VARCHAR", "20", "Text (enum)", "", "N", "N", "'Connecting'", "CHECK IN ('Connecting', 'Connected', 'Unreachable')", "Drives the Connecting / Error states.", "Connected"),
        ("LastErrorMessage", "VARCHAR", "500", "Text", "", "N", "Y", "NULL", "0–500 characters", "Last Hue API error, shown in the Error state.", "Bridge did not respond"),
        ("LastSyncDate", "TIMESTAMPTZ", "8 B", TS, "", "N", "Y", "NULL", "Valid timestamp", "Last time the list of loads was synced from the bridge.", "2026-11-10 09:16:03+00"),
        ("HueAppKey", "VARCHAR", "64", "Alphanumeric token", "", "N", "Y", "NULL", "Up to 64 characters, as issued by the bridge on link-button press; never sent to the browser", "Application key the app needs for Hue API calls; NULL until paired.", "(secret, not shown)"),
    ]),
]
for i, (name, desc, cols) in enumerate(DD, 1):
    doc.add_heading(f"2.{i} {name}", level=2).paragraph_format.keep_with_next = True
    para(desc, after=4).paragraph_format.keep_with_next = True
    # Key is shown in the ERD; a real default is folded into Acceptable values.
    rows = [c[:4] + c[5:7] + ((c[8] + (f"; Default: {c[7]}" if c[7] not in ("—", "NULL", "identity") else "")),) + c[9:]
            for c in cols]
    table([H] + rows, W, size=7.5, bold_cols=(0,), keep_together=True)
    para(after=4)

doc.add_heading(f"2.{len(DD) + 1} Indexes", level=2)
para(
    "PostgreSQL indexes every PRIMARY KEY and UNIQUE constraint automatically but not foreign keys. Each FK below "
    "is covered by an index whose first column is the FK column. Three extra indexes cover the FKs that are not.",
    after=4,
)
idx = [
    ("Index", "Table (columns)", "Type", "Used for"),
    ("PK of each table", "All nine tables (PK columns)", "Unique (PK)", "Lookups and joins by ID"),
    ("UNIQUE (GoogleID), UNIQUE (Email)", "DESIGNER, CLIENT", "Unique", "Sign-in lookup by Google ID; designer searches clients by email (UC-12)"),
    ("UNIQUE (DesignerID, SceneName)", "SCENE", "Unique", "Scene-name check on save; also covers FK1 (a designer's scenes)"),
    ("ix_scene_assignment_client", "SCENE_ASSIGNMENT (ClientID)", "Non-unique", "Client Home screen lists the client's scenes (FK2)"),
    ("UNIQUE (SceneID, GroupName)", "LIGHT_GROUP", "Unique", "Group-name check; covers FK1 (a scene's groups)"),
    ("UNIQUE (GroupID, SceneID)", "LIGHT_GROUP", "Unique", "Target of LIGHT_GROUP_LOAD FK1"),
    ("ix_scene_load_load", "SCENE_LOAD (LoadID)", "Non-unique", "Scenes that use a load; cascade when a load is removed (FK2)"),
    ("ix_light_group_load_group", "LIGHT_GROUP_LOAD (GroupID, SceneID)", "Non-unique", "List a group's loads; cascade when a group is deleted (FK1). The PK covers FK2"),
    ("UNIQUE (BridgeID, HueDeviceID)", "LOAD", "Unique", "Upsert during bridge sync; covers FK1 (a bridge's loads)"),
    ("UNIQUE (ClientID)", "HUE_BRIDGE", "Unique", "One bridge per client; covers FK1"),
]
table(idx, [2.3, 2.4, 1.0, 3.8], size=8.5, bold_cols=(0,), keep_together=True)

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
# Wireframe-only captions where the wireframe has moved ahead of the mockup.
WIRE_CAPS = {
    "P2": "UC-2 Select a Scene and UC-3 Activate / Deactivate. Each assigned scene has its own on/off toggle and a favorite star; Hue Bridge status on top.",
    "P5": "Error state: bridge unreachable or Hue API call failed. Scene toggles are disabled until the bridge reconnects. No auto-retry; Try again reconnects.",
}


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
        if prefix == "wire":
            cap = WIRE_CAPS.get(code, cap)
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
