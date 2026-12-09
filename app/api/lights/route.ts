// GET / POST /api/lights: control the lights from anywhere with an API key. See docs/demo/light-api.md.
import { BridgeUnreachableError } from "@/lib/bridge/local";
import { relayConfigured, sendToBridge } from "@/lib/bridge/relay";
import type { HueOp } from "@/lib/bridge/types";
import { LIGHTS } from "@/lib/bridge/lights";
import { ensureDemoSetup, findClientByEmail, getAssignedScenes, getSceneLoadRows } from "@/lib/db/queries";
import { buildLightOps, checkApiKey, parseLightCommand } from "@/lib/light-api";
import { buildAllOffOps, buildAllOnOps, buildSceneOffOps, buildSceneOps, resolveSceneLoads } from "@/lib/scene";
import { sceneSlugs, slugify } from "@/lib/scene-slug";

const fail = (status: number, error: string, extra: object = {}) => Response.json({ ok: false, error, ...extra }, { status });

function refuse(request: Request): Response | null {
  const check = checkApiKey(request.headers.get("authorization"), process.env.DAISY_API_KEY);
  if (check === "off") return fail(503, "The light API is off. Set DAISY_API_KEY on the server.");
  if (check === "denied") return fail(401, "Missing or wrong API key.");
  return null;
}

/** The scenes of the client the API acts for (DAISY_API_CLIENT_EMAIL), or null if that isn't set up. */
async function apiScenes() {
  const email = process.env.DAISY_API_CLIENT_EMAIL;
  const client = email ? await findClientByEmail(email) : null;
  if (!client) return null;
  if (!client.hasBridge) await ensureDemoSetup(client.clientId); // as the app does on a client's first page
  const scenes = await getAssignedScenes(client.clientId);
  const slugs = sceneSlugs(scenes);
  return { client, scenes: scenes.map((s) => ({ ...s, slug: slugs.get(s.sceneId)! })) };
}

const NO_CLIENT = "Scenes aren't set up. Set DAISY_API_CLIENT_EMAIL on the server to a client's email.";

export async function GET(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  try {
    const found = await apiScenes();
    return Response.json({
      ok: true,
      lights: LIGHTS.map(({ id, name, color }) => ({ id, name, color })),
      scenes: found?.scenes.map(({ slug, name }) => ({ scene: slug, name })) ?? [],
    });
  } catch (e) {
    console.error("[api/lights]", e);
    return fail(500, "Something went wrong on the server.");
  }
}

export async function POST(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  const parsed = parseLightCommand(await request.json().catch(() => null));
  if (!parsed.ok) return fail(400, parsed.error);
  if (!relayConfigured()) return fail(503, "No bridge is set up on the server. See docs/demo/light-api.md.");
  const { command } = parsed;

  try {
    let ops: HueOp[];
    let sceneName: string | undefined;
    if (command.kind === "light") {
      ops = buildLightOps(command.light, command.change);
    } else {
      const found = await apiScenes();
      if (!found) return fail(503, NO_CLIENT);
      const wanted = slugify(command.scene);
      const scene = found.scenes.find((s) => s.slug === wanted);
      if (!scene) return fail(404, `No scene called "${command.scene}".`, { scenes: found.scenes.map((s) => s.slug) });
      sceneName = scene.name;
      const seconds = command.seconds ?? scene.transitionTime;
      if (scene.isDefault) {
        ops = scene.name === "All On" && command.on ? buildAllOnOps(seconds) : buildAllOffOps(seconds);
      } else {
        const resolved = resolveSceneLoads(await getSceneLoadRows(found.client.clientId, scene.sceneId));
        ops = command.on ? buildSceneOps(resolved, seconds) : buildSceneOffOps(resolved, [], seconds);
      }
      if (ops.length === 0) return fail(409, `${scene.name} has no lights to change.`);
    }
    const result = await sendToBridge(ops);
    if (!result.ok) return fail(502, "The board refused the command.", { errors: result.errors });
    return Response.json({ ok: true, ...(sceneName ? { scene: sceneName } : {}), applied: ops.length });
  } catch (e) {
    console.error("[api/lights]", e);
    if (e instanceof BridgeUnreachableError) return fail(504, `The board didn't confirm the command: ${e.message}.`);
    return fail(500, "Something went wrong on the server.");
  }
}
