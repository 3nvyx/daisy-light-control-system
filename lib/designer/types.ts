// The designer side's shared contract: data shapes passed from the server to the designer screens,
// and the Server Actions those screens call. Pure types, safe to import anywhere.
//
// How scenes map to lights: every client owns a HUE_BRIDGE with its own LOAD rows. A designer "bridge" is one
// BridgeAddress (several clients' HUE_BRIDGE rows can share it). A light is one bridge address + HueDeviceID:
// bridges can have different lights, and HueDeviceIDs repeat across bridges ("1" on two bridges is two lights).
// A scene controls exactly the lights picked. Saving writes one SCENE_LOAD row (and LIGHT_GROUP_LOAD row) for
// every HUE_BRIDGE row at that light's address with that HueDeviceID, so each client sharing the bridge gets it.
// The designer selects any number of bridges on the Scenes page (a cookie, see bridge-cookie.ts).

/** The editor's identity for a light: bridge address + HueDeviceID. Use it for React keys, selection and maps. */
export const lightKey = (bridgeAddress: string, hueDeviceId: string) => `${bridgeAddress}#${hueDeviceId}`;

/** A light the designer can put in a scene: one per bridge address and HueDeviceID. */
export type DesignerLight = {
  /** lightKey(bridgeAddress, hueDeviceId). */
  key: string;
  bridgeAddress: string;
  /** The bridge's display name (DesignerBridge.name), for headings in the editor. */
  bridgeName: string;
  hueDeviceId: string;
  name: string;
  /** Extended colour light (hue and saturation). False = white only, brightness alone. */
  supportsColor: boolean;
};

/** A light group inside one scene: one colour and brightness for several lights. */
export type DraftGroup = {
  /** Stable key while editing: "g<GroupID>" for saved groups, any unique string for new ones. */
  key: string;
  name: string;
  /** "#RRGGBB", upper case. */
  color: string;
  /** 0 to 100. */
  brightness: number;
};

/** One light in the scene. color / brightness null = inherit the group's (or near-white / 100 % with no group). */
export type DraftLoad = {
  bridgeAddress: string;
  hueDeviceId: string;
  groupKey: string | null;
  isOn: boolean;
  color: string | null;
  brightness: number | null;
};

/** Everything the editor saves. Lights left out of `loads` are not in the scene. */
export type SceneDraft = {
  name: string;
  description: string;
  groups: DraftGroup[];
  loads: DraftLoad[];
};

/** A saved scene, loaded into the editor (M3). */
export type SceneForEditor = SceneDraft & {
  sceneId: number;
  isDefault: boolean;
  isLocked: boolean;
  /** ISO time of the last save. */
  lastModified: string;
};

export type SceneClientRef = { clientId: number; name: string };

/** One tile on the scene list (M2). */
export type DesignerSceneSummary = {
  sceneId: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  isLocked: boolean;
  /** Lights in the scene, and how many of them it turns on. Defaults count every light. */
  lightCount: number;
  onCount: number;
  groupCount: number;
  /** CSS gradient preview, from lib/scene.ts sceneSwatch. */
  swatch: string;
  /** Layered CSS background for the tile's banner, from lib/scene.ts sceneBanner. */
  banner: string;
  clients: SceneClientRef[];
  lastModified: string;
  /** Addresses of the bridges this scene has lights on (empty: no lights yet, or a built-in scene). */
  bridgeAddresses: string[];
};

/** A scene assigned to a client, as listed on the clients screen (M4). */
export type ClientAssignment = {
  sceneId: number;
  name: string;
  isDefault: boolean;
  isFavorite: boolean;
  /** Seconds. */
  transitionTime: number;
  /** ISO time. */
  assignedDate: string;
  swatch: string;
};

/** One client on the clients screen (M4). */
export type DesignerClient = {
  clientId: number;
  firstName: string;
  lastName: string;
  email: string;
  /** ISO time. */
  createdDate: string;
  bridgeStatus: "Connecting" | "Connected" | "Unreachable" | null;
  lightCount: number;
  scenes: ClientAssignment[];
};

/** A Hue bridge the designer can work on (one per BridgeAddress), and the clients who own a bridge at that address. */
export type DesignerBridge = {
  address: string;
  /** HUE_BRIDGE.BridgeName, or the address when it has none. */
  name: string;
  clients: string[];
};

export type ActionResult<T = null> = { ok: true; value: T } | { ok: false; error: string };

/**
 * The Server Actions in app/designer/actions.ts. Every one re-checks that the caller is the signed-in
 * designer and validates its arguments (Server Actions are reachable by direct POST).
 * Built-in scenes (All On, All Off) can't be saved, locked, duplicated or deleted, and can't be unassigned.
 * A locked scene can't be saved or deleted until it is unlocked. Scene names are unique per designer
 * (case-insensitive, trimmed). After a change, actions revalidate the designer pages that show it.
 */
export type DesignerActions = {
  createScene(draft: SceneDraft): Promise<ActionResult<{ sceneId: number }>>;
  /**
   * Overwrites the scene. Keeps the version it replaced in SCENE.PreviousVersion.
   * `expectedLastModified` (the editor's loaded `lastModified`): refused if the scene was saved since.
   */
  saveScene(sceneId: number, draft: SceneDraft, expectedLastModified?: string): Promise<ActionResult<SceneForEditor>>;
  setSceneLocked(sceneId: number, locked: boolean): Promise<ActionResult>;
  /** Copy named "<name> copy" (then "copy 2", ...), unlocked, assigned to nobody. */
  duplicateScene(sceneId: number): Promise<ActionResult<{ sceneId: number }>>;
  deleteScene(sceneId: number): Promise<ActionResult>;
  /** Makes these the scene's clients: adds new assignments (2 s transition), removes the rest. */
  setSceneClients(sceneId: number, clientIds: number[]): Promise<ActionResult>;
  /** Adds assignments for one client (2 s transition). Already assigned scenes are left as they are. */
  assignScenes(clientId: number, sceneIds: number[]): Promise<ActionResult>;
  unassignScene(clientId: number, sceneId: number): Promise<ActionResult>;
  /** Renames the bridge at `address` (every client's HUE_BRIDGE row there). 1 to LIMITS.bridgeName characters. */
  renameBridge(address: string, name: string): Promise<ActionResult>;
};

/** Limits shared by the editor's inputs and the server's checks (match db/schema.sql). */
export const LIMITS = { sceneName: 100, description: 500, groupName: 100, bridgeName: 100 } as const;
