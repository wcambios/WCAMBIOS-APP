import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BINANCE_P2P_URL = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search";
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Comparación en tiempo constante para validar x-relay-secret sin filtrar longitud ni prefijos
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

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({ ok: true, service: "wcambios-binance-relay-supabase" }),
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

  let body: { payload?: unknown };
  try {
    body = (await req.json()) as { payload?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!body?.payload || typeof body.payload !== "object") {
    return new Response(JSON.stringify({ error: "Missing payload object" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Reenviar exclusivamente al endpoint permitido de Binance P2P (sin open-proxy)
  const upstream = await fetch(BINANCE_P2P_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "es-ES,es;q=0.9",
      Origin: "https://p2p.binance.com",
      Referer: "https://p2p.binance.com/",
      "User-Agent": CHROME_UA,
    },
    body: JSON.stringify(body.payload),
  });

  const upstreamText = await upstream.text();
  return new Response(upstreamText, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "x-relay-upstream-status": String(upstream.status),
    },
  });
});
