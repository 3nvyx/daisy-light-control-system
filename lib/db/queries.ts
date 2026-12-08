import "server-only";
import type { SceneLoadRow } from "@/lib/scene";
import { db } from "./client";

export type ClientRecord = {
  clientId: number;
  email: string;
  firstName: string;
  lastName: string;
  avatar: string | null;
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
           LastName AS "lastName", Avatar AS "avatar"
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
 * and anyone else becomes a new Client with the two Default Scenes assigned.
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
