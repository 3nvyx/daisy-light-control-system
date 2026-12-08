// The demo bridge's lights, per docs/demo/bridge-api.md.
export const LIGHTS = [
  { id: "1", name: "Pendant L", type: "Extended color light", color: true },
  { id: "2", name: "Pendant R", type: "Extended color light", color: true },
  { id: "3", name: "Cove 1", type: "Dimmable light", color: false },
  { id: "4", name: "Cove 2", type: "Dimmable light", color: false },
  { id: "5", name: "Desk", type: "Dimmable light", color: false },
] as const;

export const COLOR_LIGHT_IDS: ReadonlySet<string> = new Set(
  LIGHTS.filter((l) => l.color).map((l) => l.id),
);

/** Near-white used for All On, groups' default colour and loads with no colour. */
export const NEAR_WHITE = "#FFF7E8";

export const BRIDGE_ID = process.env.NEXT_PUBLIC_BRIDGE_ID || "daisy-demo-01";
