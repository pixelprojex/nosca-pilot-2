/* WHICH BUILD THIS IS, AND WHETHER THE SERVER HAS A NEWER ONE.
 *
 * The build stamps its time into the bundle (VITE_BUILD_TIME) and into
 * /version.json, which is never cached (vite.config.js). The signed-in app
 * asks on every return to the front and by hand, Settings › Sync (its own
 * copy of the question, in Nosca.jsx); the front door asks the same while
 * nobody is signed in (App.jsx, useFrontDoorUpdate).
 */
export const BUILD_TIME = (import.meta.env && import.meta.env.VITE_BUILD_TIME) || "";

/* what the server is serving against what this page runs: "newer", "same", or null when it could not be asked */
export async function serverBuild() {
  if (!BUILD_TIME || typeof fetch === "undefined") return null;
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j || typeof j.built !== "string") return null;
    return j.built > BUILD_TIME ? "newer" : "same";
  } catch (e) { return null; }                                  // offline, or a server without a stamp yet
}

/* WORDS A RELOAD WOULD LOSE: a field on the page that holds anything typed but an email address — a name, a
   password, a date, a code. An email address is not counted: the front door carries it across a reload
   (Auth's resume). A box, a choice or a file is not words; a field that cannot be typed in is not the person's. */
const NOT_WORDS = ["checkbox", "radio", "hidden", "button", "submit", "reset", "file", "range", "color", "image"];
export function typedOnPage(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return false;
  return [...doc.querySelectorAll("input, textarea")].some((el) => {
    if (el.disabled || el.readOnly) return false;
    const type = String(el.getAttribute("type") || "text").toLowerCase();
    if (NOT_WORDS.includes(type)) return false;
    if (type === "email") return false;
    return String(el.value || "").trim() !== "";
  });
}
