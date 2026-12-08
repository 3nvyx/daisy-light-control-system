// The cookie holding the bridges the designer selected on the Scenes page: a JSON array of BridgeAddress
// strings, URI-encoded. Read on the server so the designer pages load those bridges' lights and scenes;
// written in the browser by the bridge menu. Pure helpers, safe on either side.
export const BRIDGE_COOKIE = "daisy_designer_bridges";

/** The cookie value for these addresses ("" when none: delete the cookie). */
export function encodeBridgeCookie(addresses: string[]): string {
  return addresses.length === 0 ? "" : encodeURIComponent(JSON.stringify([...new Set(addresses)]));
}

/** The addresses in a cookie value; [] when missing or malformed. Not checked against the real bridges. */
export function decodeBridgeCookie(value: string | undefined): string[] {
  if (!value) return [];
  try {
    // Raw JSON first: a cookie library may already have decoded the value, and decoding twice breaks a "%" in it.
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = JSON.parse(decodeURIComponent(value));
    }
    return Array.isArray(parsed) ? [...new Set(parsed.filter((a): a is string => typeof a === "string" && a.trim() !== ""))] : [];
  } catch {
    return [];
  }
}
