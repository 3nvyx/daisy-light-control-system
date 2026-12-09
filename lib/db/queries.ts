import "server-only";
import { BRIDGE_ID, LIGHTS } from "@/lib/bridge/lights";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import type { SceneLoadRow } from "@/lib/scene";
import { db } from "./client";

export type ClientRecord = {
  clientId: number;
  email: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
  /** False until the client has a HUE_BRIDGE row; ensureDemoSetup gives them the demo one. */
  hasBridge: boolean;
};

export type BridgeRecord = {
  bridgeId: number;
  bridgeAddress: string;
  connectionStatus: "Connecting" | "Connected" | "Unreachable";
  lastErrorMessage: string | null;
  lightIds: string[];
};

export type AssignedScene = {
  sceneId: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  isFavorite: boolean;
  transitionTime: number;
  groupCount: number;
  designer: string;
};

export type SceneLoadRowWithScene = SceneLoadRow & { sceneId: number };

export async function findClientByEmail(email: string): Promise<ClientRecord | null> {
  const rows = await db()`
    SELECT ClientID AS "clientId", Email AS "email", FirstName AS "firstName",
           LastName AS "lastName", Avatar AS "avatar",
           EXISTS (SELECT 1 FROM hue_bridge b WHERE b.ClientID = client.ClientID) AS "hasBridge"
    FROM client WHERE Email = ${email.trim().toLowerCase()}`;
  return (rows[0] as ClientRecord | undefined) ?? null;
}

/** Each mock sign-in as this client stamps LastLoginDate. */
export async function recordClientLogin(email: string) {
  await db()`
    UPDATE client SET LastLoginDate = GREATEST(now(), AccountCreationDate)
    WHERE Email = ${email.trim().toLowerCase()}`;
}

export type GoogleIdentity = {
  /** Google's stable account id (`sub`), stored as GoogleID. */
  googleId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
};

export type LinkResult = "designer" | "client" | "new-client" | "conflict";

// GoogleID matches when it's still the seed placeholder "pending:<email>" or already this account.
// A different real GoogleID means another Google account claimed this email first: refuse.

/**
 * Real Google sign-in (UC-1). The email decides the role: a DESIGNER row wins, then a CLIENT row,
 * and anyone else becomes a new Client with the two Default Scenes assigned (the demo bridge and scenes
 * follow on their first page, from ensureDemoSetup).
 */
export async function linkGoogleAccount(g: GoogleIdentity): Promise<LinkResult> {
  const sql = db();
  const email = g.email.trim().toLowerCase();
  const pending = `pending:${email}`;

  const designer = await sql`
    UPDATE designer SET GoogleID = ${g.googleId}, LastLoginDate = GREATEST(now(), AccountCreationDate)
    WHERE Email = ${email} AND GoogleID IN (${pending}, ${g.googleId})
    RETURNING DesignerID`;
  if (designer.length) return "designer";
  if ((await sql`SELECT 1 FROM designer WHERE Email = ${email}`).length) return "conflict";

  const client = await sql`
    UPDATE client SET GoogleID = ${g.googleId}, LastLoginDate = GREATEST(now(), AccountCreationDate)
    WHERE Email = ${email} AND GoogleID IN (${pending}, ${g.googleId})
    RETURNING ClientID`;
  if (client.length) return "client";
  if ((await sql`SELECT 1 FROM client WHERE Email = ${email}`).length) return "conflict";

  // One statement, so the client and its Default Scene assignments are created together.
  // ON CONFLICT covers a double-click racing two first sign-ins.
  await sql`
    WITH c AS (
      INSERT INTO client (GoogleID, Email, FirstName, LastName, Avatar, LastLoginDate)
      VALUES (${g.googleId}, ${email}, ${g.firstName}, ${g.lastName}, ${g.avatar}, now())
      ON CONFLICT DO NOTHING
      RETURNING ClientID
    )
    INSERT INTO scene_assignment (SceneID, ClientID)
    SELECT s.SceneID, c.ClientID FROM c CROSS JOIN scene s WHERE s.IsDefault`;
  return (await findClientByEmail(email)) ? "new-client" : "conflict";
}

/**
 * For now every client gets the demo set-up: the first time a client has no HUE_BRIDGE row (a new Google
 * sign-in, or one from before this existed), they get a copy of the demo client's bridge, its LOAD rows,
 * those lights' SCENE_LOAD and LIGHT_GROUP_LOAD rows, and the demo client's scene assignments (fade times
 * too; favourites stay theirs). Scenes a designer took away from this client (SCENE_ASSIGNMENT_REMOVED)
 * are not handed back. One statement, so it all lands together; once the bridge row exists it does nothing,
 * which also makes two racing first requests safe. With no demo client, falls back to BRIDGE_ID and LIGHTS.
 * Designer saves already write every bridge with the scene's BridgeAddress, so later edits reach these lights.
 */
export async function ensureDemoSetup(clientId: number): Promise<void> {
  const template = DEMO_ACCOUNTS.find((a) => a.role === "client")?.email ?? "";
  const lights = JSON.stringify(LIGHTS.map((l) => ({ id: l.id, name: l.name })));
  await db()`
    WITH tpl AS (
      SELECT b.BridgeID, b.BridgeAddress, b.BridgeName, c.ClientID
      FROM client c JOIN hue_bridge b ON b.ClientID = c.ClientID
      WHERE c.Email = ${template} AND c.ClientID <> ${clientId}
    ),
    nb AS (
      INSERT INTO hue_bridge (ClientID, BridgeAddress, BridgeName, ConnectionStatus, LastSyncDate)
      SELECT ${clientId}, COALESCE((SELECT BridgeAddress FROM tpl), ${BRIDGE_ID}),
             COALESCE((SELECT BridgeName FROM tpl), 'Demo Hue Bridge'), 'Connected', now()
      WHERE NOT EXISTS (SELECT 1 FROM hue_bridge WHERE ClientID = ${clientId})
      ON CONFLICT (ClientID) DO NOTHING
      RETURNING BridgeID
    ),
    src AS (
      SELECT l.HueDeviceID, l.LoadName FROM load l JOIN tpl ON l.BridgeID = tpl.BridgeID
      UNION ALL
      SELECT d.id, d.name FROM jsonb_to_recordset(${lights}::jsonb) AS d (id text, name text)
      WHERE NOT EXISTS (SELECT 1 FROM load l JOIN tpl ON l.BridgeID = tpl.BridgeID)
    ),
    nl AS (
      INSERT INTO load (BridgeID, HueDeviceID, LoadName)
      SELECT nb.BridgeID, src.HueDeviceID, src.LoadName FROM nb CROSS JOIN src
      RETURNING LoadID, HueDeviceID
    ),
    -- The template light with the same Hue ID, for copying its scene rows.
    pair AS (
      SELECT nl.LoadID AS new_id, tl.LoadID AS tpl_id
      FROM nl JOIN tpl ON true JOIN load tl ON tl.BridgeID = tpl.BridgeID AND tl.HueDeviceID = nl.HueDeviceID
    ),
    nsl AS (
      INSERT INTO scene_load (SceneID, LoadID, Color, Brightness, IsOn)
      SELECT sl.SceneID, pair.new_id, sl.Color, sl.Brightness, sl.IsOn
      FROM pair JOIN scene_load sl ON sl.LoadID = pair.tpl_id
      RETURNING SceneID, LoadID
    ),
    -- Reads nsl, so each group link is inserted after the SCENE_LOAD row it references.
    nlgl AS (
      INSERT INTO light_group_load (SceneID, LoadID, GroupID)
      SELECT nsl.SceneID, nsl.LoadID, g.GroupID
      FROM nsl JOIN pair ON pair.new_id = nsl.LoadID
      JOIN light_group_load g ON g.LoadID = pair.tpl_id AND g.SceneID = nsl.SceneID
      RETURNING SceneID
    )
    INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime)
    SELECT a.SceneID, ${clientId}, a.TransitionTime
    FROM scene_assignment a JOIN tpl ON a.ClientID = tpl.ClientID
    WHERE EXISTS (SELECT 1 FROM nb)
      AND NOT EXISTS (SELECT 1 FROM scene_assignment_removed r WHERE r.ClientID = ${clientId} AND r.SceneID = a.SceneID)
    ON CONFLICT (SceneID, ClientID) DO NOTHING`;
}

/**
 * An operator (CLIENT) account for someone who signs in as a designer and switches to Operator mode.
 * GoogleID gets the seed's placeholder; the Default Scenes are assigned as for any new client, and
 * ensureDemoSetup adds the demo bridge and scenes. Does nothing if the email already has a CLIENT row.
 */
export async function createOperatorClient(email: string, name: string): Promise<void> {
  const e = email.trim().toLowerCase();
  const [first = "", ...rest] = name.trim().split(/\s+/);
  const firstName = (first || e.split("@")[0]).slice(0, 50);
  const lastName = (rest.join(" ") || "-").slice(0, 50);
  await db()`
    WITH c AS (
      INSERT INTO client (GoogleID, Email, FirstName, LastName, LastLoginDate)
      VALUES (${`pending:${e}`}, ${e}, ${firstName}, ${lastName}, now())
      -- Only an existing row for this email is expected; any other conflict should fail loudly.
      ON CONFLICT (Email) DO NOTHING
      RETURNING ClientID
    )
    INSERT INTO scene_assignment (SceneID, ClientID)
    SELECT s.SceneID, c.ClientID FROM c CROSS JOIN scene s WHERE s.IsDefault`;
}

export async function findDesignerByEmail(email: string) {
  const rows = await db()`
    SELECT Email AS "email", FirstName || ' ' || LastName AS "name"
    FROM designer WHERE Email = ${email.trim().toLowerCase()}`;
  return (rows[0] as { email: string; name: string } | undefined) ?? null;
}

export async function getClientBridge(clientId: number): Promise<BridgeRecord | null> {
  const rows = await db()`
    SELECT b.BridgeID AS "bridgeId", b.BridgeAddress AS "bridgeAddress",
           b.ConnectionStatus AS "connectionStatus", b.LastErrorMessage AS "lastErrorMessage",
           COALESCE(array_agg(l.HueDeviceID ORDER BY l.HueDeviceID) FILTER (WHERE l.LoadID IS NOT NULL), '{}') AS "lightIds"
    FROM hue_bridge b LEFT JOIN load l ON l.BridgeID = b.BridgeID
    WHERE b.ClientID = ${clientId}
    GROUP BY b.BridgeID`;
  return (rows[0] as BridgeRecord | undefined) ?? null;
}

export async function getAssignedScenes(clientId: number, sceneId?: number): Promise<AssignedScene[]> {
  const rows = await db()`
    SELECT s.SceneID AS "sceneId", s.SceneName AS "name", s.Description AS "description",
           s.IsDefault AS "isDefault", a.IsFavorite AS "isFavorite", a.TransitionTime AS "transitionTime",
           (SELECT count(*)::int FROM light_group g WHERE g.SceneID = s.SceneID) AS "groupCount",
           d.FirstName || ' ' || d.LastName AS "designer"
    FROM scene_assignment a
    JOIN scene s ON s.SceneID = a.SceneID
    JOIN designer d ON d.DesignerID = s.DesignerID
    WHERE a.ClientID = ${clientId} AND (${sceneId ?? null}::int IS NULL OR s.SceneID = ${sceneId ?? null}::int)
    ORDER BY a.IsFavorite DESC, s.SceneName`;
  return rows as AssignedScene[];
}

/** SCENE_LOAD rows (with group values) on the client's own bridge. */
export async function getSceneLoadRows(clientId: number, sceneId?: number): Promise<SceneLoadRowWithScene[]> {
  const rows = await db()`
    SELECT sl.SceneID AS "sceneId", l.HueDeviceID AS "hueDeviceId", sl.IsOn AS "isOn",
           sl.Color AS "color", sl.Brightness AS "brightness",
           g.GroupColor AS "groupColor", g.GroupBrightness AS "groupBrightness"
    FROM scene_assignment a
    JOIN scene_load sl ON sl.SceneID = a.SceneID
    JOIN load l ON l.LoadID = sl.LoadID
    JOIN hue_bridge b ON b.BridgeID = l.BridgeID AND b.ClientID = a.ClientID
    LEFT JOIN light_group_load lgl ON lgl.SceneID = sl.SceneID AND lgl.LoadID = sl.LoadID
    LEFT JOIN light_group g ON g.GroupID = lgl.GroupID AND g.SceneID = lgl.SceneID
    WHERE a.ClientID = ${clientId} AND (${sceneId ?? null}::int IS NULL OR a.SceneID = ${sceneId ?? null}::int)
    ORDER BY l.HueDeviceID`;
  return rows as SceneLoadRowWithScene[];
}

export async function setFavorite(clientId: number, sceneId: number, isFavorite: boolean) {
  const rows = await db()`
    UPDATE scene_assignment SET IsFavorite = ${isFavorite}
    WHERE ClientID = ${clientId} AND SceneID = ${sceneId} RETURNING SceneID`;
  return rows.length > 0;
}

export async function setTransitionTime(clientId: number, sceneId: number, seconds: number) {
  const rows = await db()`
    UPDATE scene_assignment SET TransitionTime = ${seconds}
    WHERE ClientID = ${clientId} AND SceneID = ${sceneId} RETURNING SceneID`;
  return rows.length > 0;
}
