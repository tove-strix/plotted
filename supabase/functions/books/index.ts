// Plotted. – Bücher über die Deutsche Nationalbibliothek (DNB) und DVD-Barcodes über UPCitemdb.
// Läuft als Supabase Edge Function, damit der Browser keine CORS-Probleme hat. Nur für angemeldete Konten (JWT).
//   ?isbn=978…   → ein Buch
//   ?q=Titel     → Suche (nur gedruckte Bücher, Dubletten zusammengefasst)
//   ?blurb=IDN   → Klappentext
//   ?upc=…       → Produkttitel zu einem DVD/Blu-ray-Barcode

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (d: unknown, status = 200, cache = 86400) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": `private, max-age=${cache}` } });

const dec = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&").replace(/[\u0098\u009c]/g, "").trim();

type Field = { tag: string; sf: Record<string, string[]> };
function parseRecords(xml: string) {
  const out = [];
  for (const rec of xml.split(/<record xmlns="http:\/\/www\.loc\.gov\/MARC21\/slim"[^>]*>/).slice(1)) {
    const leader = (rec.match(/<leader>([\s\S]*?)<\/leader>/) || [])[1] || "";
    const idn = (rec.match(/<controlfield tag="001">([\s\S]*?)<\/controlfield>/) || [])[1] || "";
    const fields: Field[] = [];
    for (const m of rec.matchAll(/<datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/datafield>/g)) {
      const sf: Record<string, string[]> = {};
      for (const s of m[2].matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)) (sf[s[1]] ||= []).push(dec(s[2]));
      fields.push({ tag: m[1], sf });
    }
    const f = (tag: string, code: string) => fields.filter((x) => x.tag === tag).flatMap((x) => x.sf[code] || []);
    const isPrint = leader[6] === "a" && !f("337", "a").some((v) => /computer/i.test(v)) && !f("338", "a").some((v) => /online/i.test(v));
    const flip = (n: string) => n.includes(",") ? n.split(",").map((s) => s.trim()).reverse().join(" ") : n;
    const authors = [...f("100", "a"), ...fields.filter((x) => x.tag === "700" && (x.sf["4"] || []).includes("aut")).flatMap((x) => x.sf["a"] || [])].map(flip);
    const isbn = f("020", "a").map((v) => v.replace(/[^0-9X]/g, "")).find((v) => v.length === 13) || null;
    const yearRaw = f("264", "c")[0] || f("260", "c")[0] || f("263", "a")[0] || "";
    const y = +(yearRaw.match(/\d{4}/) || [])[0] || null;
    const pages = +((f("300", "a")[0] || "").match(/(\d+)\s*(Seiten|S\.)/) || [])[1] || null;
    const vlb = f("653", "a").find((v) => v.startsWith("(VLB-WN)"));
    const gl = vlb ? vlb.split(" / ").pop()!.split("/").pop()!.replace(/\(.*?\)/g, "").trim() : (f("655", "a")[0] || "").split(":").pop()!.trim() || null;
    const blurb = fields.find((x) => x.tag === "856" && (x.sf["3"] || []).some((v) => /Inhaltstext/i.test(v)))?.sf["u"]?.[0] || null;
    const title = f("245", "a")[0];
    if (!idn || !title) continue;
    out.push({ idn, t: title.replace(/\s*[:/]$/, ""), sub: f("245", "b")[0] || null, by: authors.slice(0, 2).join(", ") || null, y, pages, gl, isbn, blurb: !!blurb, print: isPrint });
  }
  return out;
}

async function sru(query: string, max = 40) {
  const u = `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&recordSchema=MARC21-xml&maximumRecords=${max}&query=${encodeURIComponent(query)}`;
  const r = await fetch(u, { headers: { "User-Agent": "Plotted/1.0 (personal reading list app)" } });
  if (!r.ok) throw new Error("dnb " + r.status);
  return parseRecords(await r.text());
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const p = new URL(req.url).searchParams;
  try {
    const isbn = (p.get("isbn") || "").replace(/[^0-9X]/g, "");
    if (isbn) {
      const recs = await sru(`num=${isbn}`, 10);
      const best = recs.find((r) => r.print && r.isbn === isbn) || recs.find((r) => r.print) || recs[0] || null;
      return json({ item: best ? { ...best, isbn: best.isbn || isbn } : null });
    }
    const q = (p.get("q") || "").trim();
    if (q) {
      const words = q.split(/\s+/).filter((w) => w.length > 1).slice(0, 6).map((w) => `WOE=${w.replace(/["=()]/g, "")}`);
      if (!words.length) return json({ items: [] });
      const recs = (await sru(words.join(" and "), 60)).filter((r) => r.print);
      const seen = new Map<string, typeof recs[number]>();
      for (const r of recs) {
        const k = norm(r.t) + "|" + norm(r.by || "");
        const prev = seen.get(k);
        // pro Werk die neueste Ausgabe mit ISBN behalten
        if (!prev || (!prev.isbn && r.isbn) || ((r.y || 0) > (prev.y || 0) && r.isbn)) seen.set(k, r);
      }
      const ql = norm(q);
      const items = [...seen.values()].sort((a, b) => (norm(b.t).includes(ql) ? 1 : 0) - (norm(a.t).includes(ql) ? 1 : 0)).slice(0, 20);
      return json({ items }, 200, 3600);
    }
    const idn = (p.get("blurb") || "").replace(/\D/g, "");
    if (idn) {
      const r = await fetch(`https://services.dnb.de/plus/idn/${idn}/blurb/`);
      if (!r.ok) return json({ text: null });
      const text = dec((await r.text()).replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, " ")).replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();
      return json({ text: text || null }, 200, 7 * 86400);
    }
    const upc = (p.get("upc") || "").replace(/\D/g, "");
    if (upc) {
      const r = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${upc}`);
      const d = r.ok ? await r.json() : {};
      return json({ title: d?.items?.[0]?.title || null });
    }
    return json({ error: "missing parameter" }, 400, 0);
  } catch (e) {
    return json({ error: String(e) }, 502, 0);
  }
});
