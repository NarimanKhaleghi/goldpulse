/**
 * CORS helpers. Public read-only endpoints; origins controlled via the
 * ALLOWED_ORIGINS var ("*" by default, tighten for production).
 */
export function corsHeaders(origin: string | null, allowedRaw: string | undefined): Record<string, string> {
  const list = !allowedRaw || allowedRaw.trim() === "" ? ["*"] : allowedRaw.split(",").map((s) => s.trim());
  const h: Record<string, string> = {
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "content-type, if-none-match",
    "access-control-max-age": "86400",
    vary: "origin",
  };
  if (list.includes("*")) {
    h["access-control-allow-origin"] = "*";
  } else if (origin && list.includes(origin)) {
    h["access-control-allow-origin"] = origin;
  }
  return h;
}

export function withCors(res: Response, origin: string | null, allowedRaw: string | undefined): Response {
  const h = corsHeaders(origin, allowedRaw);
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(h)) out.headers.set(k, v);
  return out;
}
