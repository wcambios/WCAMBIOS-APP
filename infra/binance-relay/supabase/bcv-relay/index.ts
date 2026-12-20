import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BCV_URL = "https://www.bcv.org.ve/";
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function extractBcvBlockValue(html: string, id: "dolar" | "euro"): { value: number | null; raw: string | null } {
  const idMatch = html.match(new RegExp(`id=["']${id}["']`, "i"));
  if (!idMatch || idMatch.index === undefined) {
    return { value: null, raw: null };
  }
  // Limitar búsqueda al contenedor del bloque actual (antes del siguiente id=...)
  const start = idMatch.index;
  const tail = html.slice(start, start + 1500);
  const nextIdOffset = tail.slice(10).search(/\bid=["'][^"']+["']/i);
  const block = nextIdOffset >= 0 ? tail.slice(0, nextIdOffset + 10) : tail;

  const strongMatch = block.match(/<strong[^>]*>\s*([0-9.,]+)\s*<\/strong>/i);
  const raw = strongMatch?.[1]?.trim() || null;
  if (!raw) return { value: null, raw: null };

  const normalized = raw.replace(/\./g, "").replace(",", ".");
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? { value: num, raw } : { value: null, raw };
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({ ok: true, service: "wcambios-bcv-relay-supabase" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const expectedSecret = Deno.env.get("RELAY_SECRET") || "";
  if (!expectedSecret) {
    return new Response(JSON.stringify({ error: "Relay secret not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const providedSecret = req.headers.get("x-relay-secret") || "";
  if (!timingSafeEqualStr(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const upstream = await fetch(BCV_URL, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-VE,es;q=0.9",
        "User-Agent": CHROME_UA,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({ ok: false, upstreamStatus: upstream.status, error: `HTTP ${upstream.status}` }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }

    const html = await upstream.text();
    const dolar = extractBcvBlockValue(html, "dolar");
    const euro = extractBcvBlockValue(html, "euro");

    if (dolar.value === null && euro.value === null) {
      return new Response(
        JSON.stringify({ ok: false, upstreamStatus: upstream.status, error: "BCV HTML selectors not found" }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        usd: dolar.value,
        eur: euro.value,
        rawUsd: dolar.raw,
        rawEur: euro.raw,
        fetchedAt: Date.now(),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    clearTimeout(timer);
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
      { status: 502, headers: { "Content-Type": "application/json" } },
    );
  }
});
