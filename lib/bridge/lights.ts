// The demo bridge's lights, per docs/demo/bridge-api.md. Every light takes a colour in the app (designer, scenes,
// emulator, previews); the ESP32 board itself has one-colour LEDs and follows brightness only.
export const LIGHTS = [
  { id: "1", name: "Green LED", type: "Extended color light", color: true },
  { id: "2", name: "Blue LED", type: "Extended color light", color: true },
  { id: "3", name: "Red LED", type: "Extended color light", color: true },
  { id: "4", name: "Yellow LED", type: "Extended color light", color: true },
  { id: "5", name: "White LED", type: "Extended color light", color: true },
] as const;

export const COLOR_LIGHT_IDS: ReadonlySet<string> = new Set(
  LIGHTS.filter((l) => l.color).map((l) => l.id),
);

/** Near-white used for All On, groups' default colour and loads with no colour. */
export const NEAR_WHITE = "#FFF7E8";

export const BRIDGE_ID = process.env.NEXT_PUBLIC_BRIDGE_ID || "daisy-demo-01";
