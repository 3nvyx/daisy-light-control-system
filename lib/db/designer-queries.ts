import "server-only";
import type { SceneLoadRow } from "@/lib/scene";
import type { DraftGroup, DraftLoad, SceneClientRef, SceneDraft } from "@/lib/designer/types";
import { db } from "./client";

// The designer's side of the database. A designer light is one bridge address + HueDeviceID (see
// lib/designer/types.ts): several clients' HUE_BRIDGE rows can share a BridgeAddress, so reads take one row
// per (address, HueDeviceID), from the lowest BridgeID at that address, and writes fan a light's settings out
// to the LOAD row with that HueDeviceID on every HUE_BRIDGE row at that address (and no other address).
// Reads that take `addresses` cover those bridges only; null means every bridge.

export type SceneMeta = {
  sceneId: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  isLocked: boolean;
  groupCount: number;
  lastModified: string;
  clients: SceneClientRef[];
};

export type DesignerSceneLoadRow = SceneLoadRow & { sceneId: number; bridgeAddress: string };

export type LightRow = { bridgeAddress: string; hueDeviceId: string; name: string };

export type ClientRow = {
  clientId: number;
  firstName: string;
  lastName: string;
  email: string;
  createdDate: string;
  bridgeStatus: "Connecting" | "Connected" | "Unreachable" | null;
  lightCount: number;
};

export type AssignmentRow = {
  clientId: number;
  sceneId: number;
  isFavorite: boolean;
  transitionTime: number;
  assignedDate: string;
};

/** Timestamps arrive as Date or string depending on the driver's parsers; always hand out ISO strings. */
const iso = (v: unknown) => new Date(v as string).toISOString();

// Defaults first (All On, then All Off), then by name.
const SCENE_ORDER = `s.IsDefault DESC, s.SceneName <> 'All On', lower(s.SceneName), s.SceneID`;

/** Rows on the bridges at `addresses`, or every bridge when it's null. Use with a `b` alias for HUE_BRIDGE. */
const onBridges = (addresses: string[] | null) =>
  db()`(${addresses}::text[] IS NULL OR b.BridgeAddress = ANY(${addresses}::text[]))`;

export async function findDesignerId(email: string): Promise<number | null> {
  const rows = await db()`SELECT DesignerID AS "id" FROM designer WHERE Email = ${email.trim().toLowerCase()}`;
  return (rows[0]?.id as number | undefined) ?? null;
}

/**
 * One light per bridge address and HueDeviceID on the bridges at `addresses` (every bridge when null),
 * named from the lowest BridgeID's LOAD row. Ordered by address, then HueDeviceID as text.
 */
export async function listLightRows(addresses: string[] | null = null): Promise<LightRow[]> {
  if (addresses?.length === 0) return [];
  const rows = await db()`
    SELECT DISTINCT ON (b.BridgeAddress, l.HueDeviceID)
           b.BridgeAddress AS "bridgeAddress", l.HueDeviceID AS "hueDeviceId", l.LoadName AS "name"
    FROM load l JOIN hue_bridge b ON b.BridgeID = l.BridgeID
    WHERE ${onBridges(addresses)}
    ORDER BY b.BridgeAddress, l.HueDeviceID, l.BridgeID`;
  return rows as LightRow[];
}

/** The designer's scenes (or one of them), with group counts and assigned clients. */
export async function listSceneMeta(designerId: number, sceneId?: number): Promise<SceneMeta[]> {
  const rows = await db()`
    SELECT s.SceneID AS "sceneId", s.SceneName AS "name", s.Description AS "description",
           s.IsDefault AS "isDefault", s.IsLocked AS "isLocked", s.LastModifiedDate AS "lastModified",
           (SELECT count(*)::int FROM light_group g WHERE g.SceneID = s.SceneID) AS "groupCount",
           COALESCE((
             SELECT json_agg(json_build_object('clientId', c.ClientID, 'name', c.FirstName || ' ' || c.LastName)
                             ORDER BY c.FirstName, c.LastName, c.ClientID)
             FROM scene_assignment a JOIN client c ON c.ClientID = a.ClientID
             WHERE a.SceneID = s.SceneID
           ), '[]') AS "clients"
    FROM scene s
    WHERE s.DesignerID = ${designerId} AND (${sceneId ?? null}::int IS NULL OR s.SceneID = ${sceneId ?? null}::int)
    ORDER BY ${db().unsafe(SCENE_ORDER)}`;
  return rows.map((r) => ({ ...r, lastModified: iso(r.lastModified) })) as SceneMeta[];
}

/**
 * SCENE_LOAD rows of the designer's scenes on the bridges at `addresses` (every bridge when null), one per
 * scene, bridge address and HueDeviceID, with group values.
 */
export async function listSceneLoadRows(designerId: number, addresses: string[] | null = null): Promise<DesignerSceneLoadRow[]> {
  if (addresses?.length === 0) return [];
  const rows = await db()`
    SELECT DISTINCT ON (sl.SceneID, b.BridgeAddress, l.HueDeviceID)
           sl.SceneID AS "sceneId", b.BridgeAddress AS "bridgeAddress", l.HueDeviceID AS "hueDeviceId", sl.IsOn AS "isOn",
           sl.Color AS "color", sl.Brightness AS "brightness",
           g.GroupColor AS "groupColor", g.GroupBrightness AS "groupBrightness"
    FROM scene s
    JOIN scene_load sl ON sl.SceneID = s.SceneID
    JOIN load l ON l.LoadID = sl.LoadID
    JOIN hue_bridge b ON b.BridgeID = l.BridgeID
    LEFT JOIN light_group_load lgl ON lgl.SceneID = sl.SceneID AND lgl.LoadID = sl.LoadID
    LEFT JOIN light_group g ON g.GroupID = lgl.GroupID AND g.SceneID = lgl.SceneID
    WHERE s.DesignerID = ${designerId} AND ${onBridges(addresses)}
    ORDER BY sl.SceneID, b.BridgeAddress, l.HueDeviceID, l.BridgeID`;
  return rows as DesignerSceneLoadRow[];
}

/**
 * A scene's groups and its lights on every bridge it uses, as the editor sees them. Group keys are "g<GroupID>".
 * Always every bridge: saving replaces the whole scene, so the editor must hold all of its lights.
 */
export async function getSceneContent(sceneId: number): Promise<{ groups: DraftGroup[]; loads: DraftLoad[] }> {
  const sql = db();
  const [groups, loads] = await Promise.all([
    sql`
      SELECT 'g' || GroupID AS "key", GroupName AS "name", upper(GroupColor) AS "color", GroupBrightness AS "brightness"
      FROM light_group WHERE SceneID = ${sceneId} ORDER BY GroupID`,
    sql`
      SELECT DISTINCT ON (b.BridgeAddress, l.HueDeviceID)
             b.BridgeAddress AS "bridgeAddress", l.HueDeviceID AS "hueDeviceId", 'g' || lgl.GroupID AS "groupKey",
             sl.IsOn AS "isOn", upper(sl.Color) AS "color", sl.Brightness AS "brightness"
      FROM scene_load sl
      JOIN load l ON l.LoadID = sl.LoadID
      JOIN hue_bridge b ON b.BridgeID = l.BridgeID
      LEFT JOIN light_group_load lgl ON lgl.SceneID = sl.SceneID AND lgl.LoadID = sl.LoadID
      WHERE sl.SceneID = ${sceneId}
      ORDER BY b.BridgeAddress, l.HueDeviceID, l.BridgeID`,
  ]);
  return { groups: groups as DraftGroup[], loads: loads as DraftLoad[] };
}

export async function listClientRows(): Promise<ClientRow[]> {
  const rows = await db()`
    SELECT c.ClientID AS "clientId", c.FirstName AS "firstName", c.LastName AS "lastName", c.Email AS "email",
           c.AccountCreationDate AS "createdDate", b.ConnectionStatus AS "bridgeStatus",
           (SELECT count(*)::int FROM load l WHERE l.BridgeID = b.BridgeID) AS "lightCount"
    FROM client c LEFT JOIN hue_bridge b ON b.ClientID = c.ClientID
    ORDER BY c.FirstName, c.LastName, c.ClientID`;
  return rows.map((r) => ({ ...r, createdDate: iso(r.createdDate) })) as ClientRow[];
}

export type BridgeRow = { address: string; name: string | null; clientName: string };

/** Every client's bridge, by BridgeAddress then client name. */
export async function listBridgeRows(): Promise<BridgeRow[]> {
  const rows = await db()`
    SELECT b.BridgeAddress AS "address", b.BridgeName AS "name", c.FirstName || ' ' || c.LastName AS "clientName"
    FROM hue_bridge b JOIN client c ON c.ClientID = b.ClientID
    ORDER BY b.BridgeAddress, c.FirstName, c.LastName, c.ClientID`;
  return rows as BridgeRow[];
}

/** Names every HUE_BRIDGE row at `address`. Returns how many rows changed (0: no such bridge). */
export async function renameBridgeRows(address: string, name: string): Promise<number> {
  const rows = await db()`UPDATE hue_bridge SET BridgeName = ${name} WHERE BridgeAddress = ${address} RETURNING BridgeID`;
  return rows.length;
}

/** Assignments of the designer's scenes, in scene-list order. */
export async function listAssignmentRows(designerId: number): Promise<AssignmentRow[]> {
  const rows = await db()`
    SELECT a.ClientID AS "clientId", a.SceneID AS "sceneId", a.IsFavorite AS "isFavorite",
           a.TransitionTime AS "transitionTime", a.AssignedDate AS "assignedDate"
    FROM scene_assignment a JOIN scene s ON s.SceneID = a.SceneID
    WHERE s.DesignerID = ${designerId}
    ORDER BY ${db().unsafe(SCENE_ORDER)}`;
  return rows.map((r) => ({ ...r, assignedDate: iso(r.assignedDate) })) as AssignmentRow[];
}

/** True if another of the designer's scenes has this name (trimmed, case-insensitive). */
export async function sceneNameTaken(designerId: number, name: string, exceptSceneId?: number) {
  const rows = await db()`
    SELECT 1 FROM scene
    WHERE DesignerID = ${designerId} AND lower(btrim(SceneName)) = lower(btrim(${name}))
      AND SceneID <> ${exceptSceneId ?? 0}`;
  return rows.length > 0;
}

export async function listSceneNames(designerId: number): Promise<string[]> {
  const rows = await db()`SELECT SceneName AS "name" FROM scene WHERE DesignerID = ${designerId}`;
  return rows.map((r) => r.name as string);
}

/** Draft groups and lights as JSON for jsonb_to_recordset; loads carry their group's name, the natural key. */
function contentJson(draft: SceneDraft) {
  const groupName = new Map(draft.groups.map((g) => [g.key, g.name]));
  return {
    groups: JSON.stringify(draft.groups.map(({ name, color, brightness }) => ({ name, color, brightness }))),
    loads: JSON.stringify(
      draft.loads.map((l) => ({
        bridgeAddress: l.bridgeAddress,
        hueDeviceId: l.hueDeviceId,
        groupName: l.groupKey ? (groupName.get(l.groupKey) ?? null) : null,
        isOn: l.isOn,
        color: l.color,
        brightness: l.brightness,
      })),
    ),
  };
}

type Sql = ReturnType<typeof db>;

/**
 * Statements that write a draft's groups and lights into `scene` (a subquery yielding one SceneID):
 * groups, then for each light one SCENE_LOAD row per HUE_BRIDGE row at its address (that row's LOAD with its
 * HueDeviceID), then their group links. Lights on no bridge any more write nothing.
 */
function contentStatements(sql: Sql, scene: ReturnType<Sql>, draft: SceneDraft) {
  const { groups, loads } = contentJson(draft);
  return [
    sql`
      INSERT INTO light_group (SceneID, GroupName, GroupColor, GroupBrightness)
      SELECT sc.SceneID, g.name, g.color, g.brightness
      FROM (${scene}) sc
      CROSS JOIN jsonb_to_recordset(${groups}::jsonb) AS g (name text, color text, brightness int)`,
    sql`
      INSERT INTO scene_load (SceneID, LoadID, Color, Brightness, IsOn)
      SELECT sc.SceneID, l.LoadID, d.color, d.brightness, d."isOn"
      FROM (${scene}) sc
      CROSS JOIN jsonb_to_recordset(${loads}::jsonb)
           AS d ("bridgeAddress" text, "hueDeviceId" text, color text, brightness int, "isOn" boolean)
      JOIN hue_bridge b ON b.BridgeAddress = d."bridgeAddress"
      JOIN load l ON l.BridgeID = b.BridgeID AND l.HueDeviceID = d."hueDeviceId"`,
    sql`
      INSERT INTO light_group_load (SceneID, LoadID, GroupID)
      SELECT sc.SceneID, l.LoadID, g.GroupID
      FROM (${scene}) sc
      CROSS JOIN jsonb_to_recordset(${loads}::jsonb) AS d ("bridgeAddress" text, "hueDeviceId" text, "groupName" text)
      JOIN hue_bridge b ON b.BridgeAddress = d."bridgeAddress"
      JOIN load l ON l.BridgeID = b.BridgeID AND l.HueDeviceID = d."hueDeviceId"
      JOIN light_group g ON g.SceneID = sc.SceneID AND g.GroupName = d."groupName"`,
  ];
}

/** Creates a scene with its groups and lights in one transaction. Throws on a duplicate exact name (23505). */
export async function insertScene(designerId: number, draft: SceneDraft): Promise<number> {
  const sql = db();
  // The INSERT either succeeds or aborts the transaction, so the (DesignerID, SceneName) lookup finds this scene.
  const scene = sql`SELECT SceneID FROM scene WHERE DesignerID = ${designerId} AND SceneName = ${draft.name}`;
  const [created] = await sql.transaction([
    sql`
      INSERT INTO scene (DesignerID, SceneName, Description)
      VALUES (${designerId}, ${draft.name}, ${draft.description || null})
      RETURNING SceneID AS "sceneId"`,
    ...contentStatements(sql, scene, draft),
  ]);
  return created[0].sceneId as number;
}

/**
 * Overwrites an unlocked, non-default scene of this designer: name, description, groups and lights,
 * keeping `previous` in PreviousVersion. Every statement is guarded, so a scene locked meanwhile is left
 * untouched. Returns false if the guard failed.
 */
export async function updateScene(
  designerId: number,
  sceneId: number,
  draft: SceneDraft,
  previous: SceneDraft,
  /** The LastModifiedDate the editor loaded (ISO, ms). When given, the save only happens if it's unchanged. */
  expectedLastModified?: string,
): Promise<boolean> {
  const sql = db();
  const editable = sql`SceneID = ${sceneId} AND DesignerID = ${designerId} AND NOT IsLocked AND NOT IsDefault`;
  const unchanged = expectedLastModified
    ? sql`AND date_trunc('milliseconds', LastModifiedDate) = ${expectedLastModified}::timestamptz`
    : sql``;
  // now() is fixed for the whole transaction, so the later statements match only a scene this UPDATE just
  // stamped. A concurrent save that lost the race updates nothing and so writes nothing.
  const scene = sql`SELECT SceneID FROM scene WHERE ${editable} AND LastModifiedDate = GREATEST(now(), CreatedDate)`;
  const [updated] = await sql.transaction([
    sql`
      UPDATE scene SET SceneName = ${draft.name}, Description = ${draft.description || null},
             LastModifiedDate = GREATEST(now(), CreatedDate), PreviousVersion = ${JSON.stringify(previous)}::jsonb
      WHERE ${editable} ${unchanged}
      RETURNING SceneID`,
    // Deleting SCENE_LOAD and LIGHT_GROUP rows cascades to LIGHT_GROUP_LOAD. Replacing the whole scene, on
    // every bridge, is safe because the editor always loads every bridge the scene uses (getSceneContent and
    // the edit page's lights), so `draft` holds all of the scene's lights, not only the selected bridges'.
    sql`DELETE FROM scene_load WHERE SceneID IN (${scene})`,
    sql`DELETE FROM light_group WHERE SceneID IN (${scene})`,
    ...contentStatements(sql, scene, draft),
  ]);
  return updated.length > 0;
}

export async function updateSceneLocked(designerId: number, sceneId: number, locked: boolean) {
  const rows = await db()`
    UPDATE scene SET IsLocked = ${locked}
    WHERE SceneID = ${sceneId} AND DesignerID = ${designerId} AND NOT IsDefault
    RETURNING SceneID`;
  return rows.length > 0;
}

/** Deletes an unlocked, non-default scene; its groups, lights and assignments cascade. */
export async function removeScene(designerId: number, sceneId: number) {
  const rows = await db()`
    DELETE FROM scene
    WHERE SceneID = ${sceneId} AND DesignerID = ${designerId} AND NOT IsLocked AND NOT IsDefault
    RETURNING SceneID`;
  return rows.length > 0;
}

/**
 * Makes `clientIds` the scene's clients: assigns the missing ones (2 s, not favourite) and, unless
 * `addOnly`, unassigns the rest. Unknown client ids are ignored. False if the scene isn't this designer's.
 */
export async function replaceSceneClients(designerId: number, sceneId: number, clientIds: number[], addOnly: boolean) {
  const sql = db();
  const scene = sql`SELECT SceneID FROM scene WHERE SceneID = ${sceneId} AND DesignerID = ${designerId}`;
  // Unticked clients' assignments move to scene_assignment_removed with their settings.
  const remove = sql`
    WITH gone AS (
      DELETE FROM scene_assignment
      WHERE SceneID IN (${scene}) AND NOT (ClientID = ANY(${clientIds}::int[]))
      RETURNING SceneID, ClientID, TransitionTime, IsFavorite
    )
    ${keepRemoved(sql`gone`)}`;
  const [found] = await sql.transaction([
    sql`${scene}`,
    ...(addOnly ? [] : [remove]),
    // Ticked clients get the scene; one who had it before gets their transition and favourite back.
    sql`
      INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime, IsFavorite)
      SELECT sc.SceneID, c.ClientID, COALESCE(r.TransitionTime, 2), COALESCE(r.IsFavorite, FALSE)
      FROM (${scene}) sc JOIN client c ON c.ClientID = ANY(${clientIds}::int[])
      LEFT JOIN scene_assignment_removed r ON r.SceneID = sc.SceneID AND r.ClientID = c.ClientID
      ON CONFLICT DO NOTHING`,
    sql`
      DELETE FROM scene_assignment_removed
      WHERE SceneID IN (${scene}) AND ClientID = ANY(${clientIds}::int[])`,
  ]);
  return found.length > 0;
}

/**
 * Keeps unassigned rows (SceneID, ClientID, TransitionTime, IsFavorite, from `rows`) in scene_assignment_removed,
 * so assigning the scene to that client again restores their settings. A later removal replaces an older one.
 */
function keepRemoved(rows: ReturnType<ReturnType<typeof db>>) {
  return db()`
    INSERT INTO scene_assignment_removed (SceneID, ClientID, TransitionTime, IsFavorite)
    SELECT SceneID, ClientID, TransitionTime, IsFavorite FROM ${rows}
    ON CONFLICT (SceneID, ClientID) DO UPDATE
      SET TransitionTime = EXCLUDED.TransitionTime, IsFavorite = EXCLUDED.IsFavorite, RemovedDate = now()`;
}

/**
 * Assigns the designer's listed scenes to a client (2 s, not favourite, or the client's own settings if the scene
 * was theirs before); existing assignments stay as they are.
 */
export async function addClientScenes(designerId: number, clientId: number, sceneIds: number[]) {
  const sql = db();
  await sql.transaction([
    sql`
      INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime, IsFavorite)
      SELECT s.SceneID, c.ClientID, COALESCE(r.TransitionTime, 2), COALESCE(r.IsFavorite, FALSE)
      FROM scene s JOIN client c ON c.ClientID = ${clientId}
      LEFT JOIN scene_assignment_removed r ON r.SceneID = s.SceneID AND r.ClientID = c.ClientID
      WHERE s.DesignerID = ${designerId} AND s.SceneID = ANY(${sceneIds}::int[])
      ON CONFLICT DO NOTHING`,
    sql`
      DELETE FROM scene_assignment_removed r USING scene s
      WHERE r.SceneID = s.SceneID AND r.ClientID = ${clientId}
        AND s.DesignerID = ${designerId} AND s.SceneID = ANY(${sceneIds}::int[])`,
  ]);
}

export async function clientExists(clientId: number) {
  return (await db()`SELECT 1 FROM client WHERE ClientID = ${clientId}`).length > 0;
}

/** Unassigns one of the designer's non-default scenes from a client, keeping the client's settings for it. */
export async function removeAssignment(designerId: number, clientId: number, sceneId: number) {
  const sql = db();
  await sql`
    WITH gone AS (
      DELETE FROM scene_assignment a USING scene s
      WHERE a.SceneID = s.SceneID AND a.ClientID = ${clientId} AND a.SceneID = ${sceneId}
        AND s.DesignerID = ${designerId} AND NOT s.IsDefault
      RETURNING a.SceneID, a.ClientID, a.TransitionTime, a.IsFavorite
    )
    ${keepRemoved(sql`gone`)}`;
}
