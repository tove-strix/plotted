// Plotted. – Buchcover zu einer ISBN. Öffentlich (Bilder können keinen Login-Header mitschicken).
// Reihenfolge: Deutsche Nationalbibliothek (Verlagscover) → Open Library → 404.
//   /cover?isbn=978…

const UA = { "User-Agent": "Plotted/1.0 (personal reading list app)" };
const ok = (r: Response) => r.ok && (r.headers.get("content-type") || "").startsWith("image/") && +(r.headers.get("content-length") || "9999") > 1200;

Deno.serve(async (req) => {
  const isbn = (new URL(req.url).searchParams.get("isbn") || "").replace(/[^0-9X]/g, "");
  if (!/^(\d{9}[\dX]|\d{13})$/.test(isbn)) return new Response("bad isbn", { status: 400 });
  const sources = [
    `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`,
    `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
  ];
  for (const u of sources) {
    try {
      const r = await fetch(u, { headers: UA, redirect: "follow" });
      if (ok(r)) {
        return new Response(r.body, {
          headers: { "Content-Type": r.headers.get("content-type")!, "Cache-Control": "public, max-age=2592000, immutable", "Access-Control-Allow-Origin": "*" },
        });
      }
    } catch (_) { /* nächste Quelle */ }
  }
  return new Response("no cover", { status: 404, headers: { "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": "*" } });
});
