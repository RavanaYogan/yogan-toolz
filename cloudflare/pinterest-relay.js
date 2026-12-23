/**
 * Cloudflare Worker that passes Pinterest videos on to the site's visitors, since
 * Pinterest's server lets no other site fetch them. It is not an open proxy: it only
 * asks one fixed server, and only for a video whose link the API signed. Whoever has
 * such a link can use it until it expires, but not for another video.
 *
 * It needs one secret, RELAY_SECRET: the API's YOGAN_PINTEREST_RELAY_SECRET.
 */
const SOURCE = "https://v1.pinimg.com";
const ANY_SITE = { "Access-Control-Allow-Origin": "*" };

function refuse(status, reason) {
  return new Response(reason, { status, headers: ANY_SITE });
}

async function isSigned(text, signature, secret) {
  const encoder = new TextEncoder();
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), algorithm, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(text));
}

const relay = {
  async fetch(request, env) {
    if (request.method !== "GET") return refuse(405, "Only GET is supported.");
    const secret = env.RELAY_SECRET?.trim();
    if (!secret) return refuse(500, "RELAY_SECRET is not set.");

    const { pathname, searchParams } = new URL(request.url);
    const expires = searchParams.get("expires") ?? "";
    const signature = searchParams.get("signature") ?? "";
    const isCurrent = Number(expires) > Date.now() / 1000;
    if (!isCurrent || !(await isSigned(`${pathname}:${expires}`, signature, secret))) {
      return refuse(403, "This link is not valid, or it has expired.");
    }

    const source = await fetch(SOURCE + pathname, { redirect: "manual" });
    if (source.status !== 200) return refuse(502, "Pinterest did not send this video.");
    const headers = new Headers({ ...ANY_SITE, "Cache-Control": "private, no-store" });
    for (const name of ["Content-Type", "Content-Length"]) {
      const value = source.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(source.body, { headers });
  },
};

export default relay;
