// Range les photos d'une partie personnalisée et les rend avec un code court.
// Les parties sont effacées automatiquement après 7 jours.
import { getStore } from "@netlify/blobs";

const MAX_AGE = 7 * 24 * 3600 * 1000;
const MAX_IMG = 40000; // caractères base64 par photo, environ 30 Ko
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const ageOf = (key) => Date.now() - parseInt(key.split("-")[0], 36);
const okImg = (v) => v === "" || (typeof v === "string" && v.length <= MAX_IMG && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v));
const okName = (v) => typeof v === "string" && v.length <= 12;

export default async (req) => {
  const store = getStore("parties");
  const url = new URL(req.url);

  if (req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (!/^[0-9a-z]{6,12}-[0-9a-z]{6}$/.test(id)) return json({ error: "code invalide" }, 400);
    if (ageOf(id) > MAX_AGE) { await store.delete(id); return json({ error: "partie expirée" }, 404); }
    const data = await store.get(id, { type: "json" });
    return data ? json(data) : json({ error: "partie introuvable" }, 404);
  }

  if (req.method === "POST") {
    const text = await req.text();
    if (text.length > 100000) return json({ error: "trop lourd" }, 413);
    let b;
    try { b = JSON.parse(text); } catch { return json({ error: "format" }, 400); }
    const data = { me: b.me || "", cpu: b.cpu || "", nm: b.nm || "", nc: b.nc || "" };
    if (!okImg(data.me) || !okImg(data.cpu) || !okName(data.nm) || !okName(data.nc)) return json({ error: "contenu refusé" }, 400);
    const id = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
    await store.setJSON(id, data);
    // ménage : on efface les parties de plus de 7 jours
    try {
      const { blobs } = await store.list();
      await Promise.all(blobs.filter((x) => ageOf(x.key) > MAX_AGE).map((x) => store.delete(x.key)));
    } catch {}
    return json({ id });
  }

  return json({ error: "méthode" }, 405);
};

export const config = { path: "/api/partie" };
