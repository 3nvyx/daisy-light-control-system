import "server-only";
import type { SceneLoadRow } from "@/lib/scene";
import type { DraftGroup, DraftLoad, SceneClientRef, SceneDraft } from "@/lib/designer/types";
import { db } from "./client";

// The designer's side of the database. Every client's bridge has the same lights (HueDeviceID), so
// writes fan a scene's per-light settings out to every bridge's LOAD row with that HueDeviceID.
// Reads take one row per HueDeviceID from the bridge the designer chose (its BridgeAddress; several
// clients' HUE_BRIDGE rows can share one), or from the lowest BridgeID when none is given.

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

export type DesignerSceneLoadRow = SceneLoadRow & { sceneId: number };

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

/** LOAD rows on the bridge at `address`, or every bridge when it's null. Use with an `l` alias for LOAD. */
const onBridge = (address: string | null) =>
  db()`(${address}::text IS NULL OR l.BridgeID IN (SELECT BridgeID FROM hue_bridge WHERE BridgeAddress = ${address}))`;

export async function findDesignerId(email: string): Promise<number | null> {
  const rows = await db()`SELECT DesignerID AS "id" FROM designer WHERE Email = ${email.trim().toLowerCase()}`;
  return (rows[0]?.id as number | undefined) ?? null;
}

/** One light per HueDeviceID on the bridge at `address` (every bridge when null), named from its LOAD row. */
export async function listLightRows(address: string | null = null): Promise<{ hueDeviceId: string; name: string }[]> {
  const rows = await db()`
    SELECT DISTINCT ON (l.HueDeviceID) l.HueDeviceID AS "hueDeviceId", l.LoadName AS "name"
    FROM load l WHERE ${onBridge(address)} ORDER BY l.HueDeviceID, l.BridgeID`;
  return rows as { hueDeviceId: string; name: string }[];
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

/** SCENE_LOAD rows of the designer's scenes on one bridge, one per scene and HueDeviceID, with group values. */
export async function listSceneLoadRows(designerId: number, address: string | null = null): Promise<DesignerSceneLoadRow[]> {
  const rows = await db()`
    SELECT DISTINCT ON (sl.SceneID, l.HueDeviceID)
           sl.SceneID AS "sceneId", l.HueDeviceID AS "hueDeviceId", sl.IsOn AS "isOn",
           sl.Color AS "color", sl.Brightness AS "brightness",
           g.GroupColor AS "groupColor", g.GroupBrightness AS "groupBrightness"
    FROM scene s
    JOIN scene_load sl ON sl.SceneID = s.SceneID
    JOIN load l ON l.LoadID = sl.LoadID
    LEFT JOIN light_group_load lgl ON lgl.SceneID = sl.SceneID AND lgl.LoadID = sl.LoadID
    LEFT JOIN light_group g ON g.GroupID = lgl.GroupID AND g.SceneID = lgl.SceneID
    WHERE s.DesignerID = ${designerId} AND ${onBridge(address)}
    ORDER BY sl.SceneID, l.HueDeviceID, l.BridgeID`;
  return rows as DesignerSceneLoadRow[];
}

/** A scene's groups and its lights on one bridge, as the editor sees them. Group keys are "g<GroupID>". */
export async function getSceneContent(
  sceneId: number,
  address: string | null = null,
): Promise<{ groups: DraftGroup[]; loads: DraftLoad[] }> {
  const sql = db();
  const [groups, loads] = await Promise.all([
    sql`
      SELECT 'g' || GroupID AS "key", GroupName AS "name", upper(GroupColor) AS "color", GroupBrightness AS "brightness"
      FROM light_group WHERE SceneID = ${sceneId} ORDER BY GroupID`,
    sql`
      SELECT DISTINCT ON (l.HueDeviceID)
             l.HueDeviceID AS "hueDeviceId", 'g' || lgl.GroupID AS "groupKey", sl.IsOn AS "isOn",
             upper(sl.Color) AS "color", sl.Brightness AS "brightness"
      FROM scene_load sl
      JOIN load l ON l.LoadID = sl.LoadID
      LEFT JOIN light_group_load lgl ON lgl.SceneID = sl.SceneID AND lgl.LoadID = sl.LoadID
      WHERE sl.SceneID = ${sceneId} AND ${onBridge(address)}
      ORDER BY l.HueDeviceID, l.BridgeID`,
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
 * groups, then one SCENE_LOAD row per bridge's LOAD with each HueDeviceID, then their group links.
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
      CROSS JOIN jsonb_to_recordset(${loads}::jsonb) AS d ("hueDeviceId" text, color text, brightness int, "isOn" boolean)
      JOIN load l ON l.HueDeviceID = d."hueDeviceId"`,
    sql`
      INSERT INTO light_group_load (SceneID, LoadID, GroupID)
      SELECT sc.SceneID, l.LoadID, g.GroupID
      FROM (${scene}) sc
      CROSS JOIN jsonb_to_recordset(${loads}::jsonb) AS d ("hueDeviceId" text, "groupName" text)
      JOIN load l ON l.HueDeviceID = d."hueDeviceId"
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
    // Deleting SCENE_LOAD and LIGHT_GROUP rows cascades to LIGHT_GROUP_LOAD.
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
  const remove = sql`
    DELETE FROM scene_assignment
    WHERE SceneID IN (${scene}) AND NOT (ClientID = ANY(${clientIds}::int[]))`;
  const [found] = await sql.transaction([
    sql`${scene}`,
    ...(addOnly ? [] : [remove]),
    sql`
      INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime, IsFavorite)
      SELECT sc.SceneID, c.ClientID, 2, FALSE
      FROM (${scene}) sc JOIN client c ON c.ClientID = ANY(${clientIds}::int[])
      ON CONFLICT DO NOTHING`,
  ]);
  return found.length > 0;
}

/** Assigns the designer's listed scenes to a client (2 s, not favourite); existing assignments stay as they are. */
export async function addClientScenes(designerId: number, clientId: number, sceneIds: number[]) {
  await db()`
    INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime, IsFavorite)
    SELECT s.SceneID, c.ClientID, 2, FALSE
    FROM scene s JOIN client c ON c.ClientID = ${clientId}
    WHERE s.DesignerID = ${designerId} AND s.SceneID = ANY(${sceneIds}::int[])
    ON CONFLICT DO NOTHING`;
}

export async function clientExists(clientId: number) {
  return (await db()`SELECT 1 FROM client WHERE ClientID = ${clientId}`).length > 0;
}

/** Unassigns one of the designer's non-default scenes from a client. */
export async function removeAssignment(designerId: number, clientId: number, sceneId: number) {
  await db()`
    DELETE FROM scene_assignment a USING scene s
    WHERE a.SceneID = s.SceneID AND a.ClientID = ${clientId} AND a.SceneID = ${sceneId}
      AND s.DesignerID = ${designerId} AND NOT s.IsDefault`;
}
