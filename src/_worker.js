import {sendNamedLead} from './named-mail.js';
const MAX_BODY_BYTES = 16_000;
const RATE_LIMIT_SECONDS = 60;

const json = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });

const clean = (value, maxLength) =>
  String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

const htmlEscape = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

async function parseBody(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) throw new Error("payload_too_large");
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return request.json();
  if (contentType.includes("form")) return Object.fromEntries((await request.formData()).entries());
  throw new Error("unsupported_content_type");
}

async function rateLimited(request) {
  try {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const bytes = new TextEncoder().encode(ip);
    const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
    const hash = [...new Uint8Array(hashBuffer)]
      .slice(0, 12)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    const key = new Request(`https://rate-limit.internal/${hash}`);
    const cache = caches.default;
    if (await cache.match(key)) return true;
    await cache.put(key, new Response("1", { headers: { "Cache-Control": `max-age=${RATE_LIMIT_SECONDS}` } }));
    return false;
  } catch {
    return false;
  }
}

function normalize(raw) {
  return {
    sourcePage: clean(raw.sourcePage,500),
    cluster: clean(raw.cluster,80),
    name: clean(raw.name, 80),
    company: clean(raw.company, 100),
    email: clean(raw.email, 160).toLowerCase(),
    date: clean(raw.date, 160),
    guests: clean(raw.guests, 80),
    message: clean(raw.message, 2000),
    page: clean(raw.page, 24),
    website: clean(raw.website, 200),
    consent: raw.consent === true || raw.consent === "true" || raw.consent === "on",
    startedAt: Number(raw.startedAt || 0)
  };
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (request.headers.get("host") || new URL(request.url).host);
  } catch {
    return false;
  }
}

async function sendWithSender(binding, payload, request, sender) {
  const country = clean(request.cf?.country || "", 16);
  const subject = ["New eventpartner.ge lead", payload.company, payload.date]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 180);

  const text = [
    "Source: SWARM",
    payload.sourcePage ? `Page: ${payload.sourcePage}` : null,
    payload.cluster ? `Cluster: ${payload.cluster}` : null,
    "Site: eventpartner.ge",
    "New eventpartner.ge enquiry",
    "",
    `Name: ${payload.name}`,
    `Email: ${payload.email}`,
    payload.company ? `Company: ${payload.company}` : null,
    payload.date ? `Event date: ${payload.date}` : null,
    payload.guests ? `Guests: ${payload.guests}` : null,
    payload.page ? `Language: ${payload.page}` : null,
    country ? `Country: ${country}` : null,
    "",
    "Event request:",
    payload.message
  ].filter((line) => line !== null).join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#172033;max-width:680px">
      <h2 style="margin:0 0 18px;color:#2f6fe4">New eventpartner.ge enquiry</h2>
      <p>Source: SWARM${payload.sourcePage ? `<br>Page: ${htmlEscape(payload.sourcePage)}` : ""}${payload.cluster ? `<br>Cluster: ${htmlEscape(payload.cluster)}` : ""}</p>
      <table style="border-collapse:collapse;width:100%;margin-bottom:20px">
        <tr><td style="padding:5px 12px 5px 0;color:#667386">Name</td><td style="padding:5px 0"><strong>${htmlEscape(payload.name)}</strong></td></tr>
        <tr><td style="padding:5px 12px 5px 0;color:#667386">Email</td><td style="padding:5px 0"><a href="mailto:${htmlEscape(payload.email)}">${htmlEscape(payload.email)}</a></td></tr>
        ${payload.company ? `<tr><td style="padding:5px 12px 5px 0;color:#667386">Company</td><td style="padding:5px 0">${htmlEscape(payload.company)}</td></tr>` : ""}
        ${payload.date ? `<tr><td style="padding:5px 12px 5px 0;color:#667386">Event date</td><td style="padding:5px 0">${htmlEscape(payload.date)}</td></tr>` : ""}
        ${payload.guests ? `<tr><td style="padding:5px 12px 5px 0;color:#667386">Guests</td><td style="padding:5px 0">${htmlEscape(payload.guests)}</td></tr>` : ""}
        ${payload.page ? `<tr><td style="padding:5px 12px 5px 0;color:#667386">Language</td><td style="padding:5px 0">${htmlEscape(payload.page)}</td></tr>` : ""}
        ${country ? `<tr><td style="padding:5px 12px 5px 0;color:#667386">Country</td><td style="padding:5px 0">${htmlEscape(country)}</td></tr>` : ""}
      </table>
      <div style="padding:16px 18px;background:#eef4ff;white-space:pre-wrap">${htmlEscape(payload.message)}</div>
      <p style="margin:18px 0 0;color:#667386;font-size:13px">Submitted via eventpartner.ge</p>
    </div>`;

  await sendNamedLead(binding,{
    to: "order@swaggy.agency",
    from: { email: sender, name: "SWARM / eventpartner.ge" },
    replyTo: { email: payload.email, name: payload.name },
    subject,
    text,
    html
  });
}

async function sendLeadEmail(binding, payload, request) {
  const sender = "leads@eventpartner.ge";
  await sendWithSender(binding, payload, request, sender);
  return sender;
}

async function handleLead(request, env) {
  if (!sameOrigin(request)) return json({ ok: false, code: "invalid_origin" }, 403);

  let raw;
  try {
    raw = await parseBody(request);
  } catch (error) {
    const status = error.message === "payload_too_large" ? 413 : 415;
    return json({ ok: false, code: error.message }, status);
  }

  const payload = normalize(raw);
  if (payload.website) return json({ ok: true });

  const age = Date.now() - payload.startedAt;
  if (!payload.startedAt || age < 1500 || age > 21_600_000) {
    return json({ ok: false, code: "invalid_form_session" }, 400);
  }
  if (!payload.name || !payload.message || !validEmail(payload.email) || !payload.consent) {
    return json({ ok: false, code: "validation_error" }, 400);
  }
  if (await rateLimited(request)) return json({ ok: false, code: "rate_limited" }, 429);
  if (!env.LEAD_EMAIL) return json({ ok: false, code: "destination_not_configured" }, 503);

  try {
    const sender = await sendLeadEmail(env.LEAD_EMAIL, payload, request);
    return json({ ok: true, sender });
  } catch (error) {
    console.error("Lead email delivery failed", error?.code || "", error?.message || error);
    return json({
      ok: false,
      code: "delivery_failed",
      message: "Please email order@swaggy.agency directly."
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const requestedHost = (request.headers.get("host") || url.host).split(":")[0];
    const isLocalHost = env.LOCAL_DEV === "true" || requestedHost === "localhost" || requestedHost === "127.0.0.1" || requestedHost === "[::1]";
    const isWorkersPreview = requestedHost.endsWith(".workers.dev");

    if (requestedHost === "www.eventpartner.ge" || (!isLocalHost && !isWorkersPreview && url.protocol !== "https:")) {
      url.protocol = "https:";
      url.hostname = "eventpartner.ge";
      return Response.redirect(url.toString(), 308);
    }

    if (url.pathname === "/api/lead") {
      if (request.method !== "POST") return json({ ok: false, code: "method_not_allowed" }, 405);
      return handleLead(request, env);
    }

    if (isWorkersPreview && url.pathname === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow"
        }
      });
    }

    const response = await env.ASSETS.fetch(request);
    if (!isWorkersPreview) return response;

    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
