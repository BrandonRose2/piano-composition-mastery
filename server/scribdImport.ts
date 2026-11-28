/**
 * Import a Scribd document as a PDF using the owner's own Scribd sign-in.
 *
 * Scribd only serves downloads to signed-in users, so the server sends the
 * browser cookie stored in SCRIBD_SESSION_COOKIE. That value may be either the
 * full `Cookie` header copied from the browser, or just the `_scribd_session` value.
 */

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export interface ScribdLink {
  docId: string;
  slug: string | null;
  url: string;
}

/**
 * Find a Scribd document link anywhere in pasted text — a bare URL or Scribd's
 * share text ("I'm reading X on Scribd. Check it out: https://www.scribd.com/document/123").
 */
export function parseScribdLink(text: string): ScribdLink | null {
  const m = text.match(
    /scribd\.com\/(?:[a-z]{2}\/)?(?:document|doc|read|book)\/(\d+)(?:\/([A-Za-z0-9._%-]+))?/i
  );
  if (!m) return null;
  const docId = m[1];
  const slug = m[2] ?? null;
  return {
    docId,
    slug,
    url: `https://www.scribd.com/document/${docId}${slug ? `/${slug}` : ""}`,
  };
}

/** Turn the stored cookie setting into a Cookie header value. */
export function buildScribdCookieHeader(stored: string): string {
  const v = stored.trim();
  if (!v) return "";
  return v.includes("=") ? v : `_scribd_session=${v}`;
}

/** "chopin-op-25-etudes" → "Chopin Op 25 Etudes" */
export function titleFromSlug(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
  if (star) return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1].trim() : null;
}

/** Best-effort title lookup from the public document page (og:title). */
async function fetchScribdTitle(
  link: ScribdLink,
  cookie: string
): Promise<string | null> {
  try {
    const res = await fetch(link.url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const og =
      html.match(
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
      ) ?? html.match(/<title>([^<]+)<\/title>/i);
    if (!og) return null;
    return (
      og[1]
        .replace(/\s*\|\s*PDF.*$/i, "")
        .replace(/\s*\|\s*Scribd.*$/i, "")
        .replace(/&amp;/g, "&")
        .replace(/&#39;/g, "'")
        .trim() || null
    );
  } catch {
    return null;
  }
}

export interface ScribdDownload {
  buffer: Buffer;
  title: string;
  fileName: string;
}

export async function downloadScribdPdf(
  link: ScribdLink,
  storedCookie: string
): Promise<ScribdDownload> {
  const cookie = buildScribdCookieHeader(storedCookie);
  if (!cookie) {
    throw new Error(
      "Scribd sign-in isn't set up yet. Add your Scribd cookie as SCRIBD_SESSION_COOKIE in Railway (Variables tab), then try again."
    );
  }

  const res = await fetch(
    `https://www.scribd.com/document_downloads/${link.docId}?extension=pdf`,
    {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "application/pdf,*/*",
        Cookie: cookie,
        Referer: link.url,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(60_000),
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `Scribd refused the download (HTTP ${res.status}). Your Scribd sign-in has probably expired — copy a fresh cookie into SCRIBD_SESSION_COOKIE in Railway. If it keeps happening with a fresh cookie, Scribd is blocking server downloads; download the PDF in your browser and drag it in instead.`
    );
  }
  if (!res.ok) throw new Error(`Scribd download failed: HTTP ${res.status}`);

  const buffer = Buffer.from(await res.arrayBuffer());
  if (!buffer.subarray(0, 5).toString("ascii").startsWith("%PDF")) {
    // Scribd answers with an HTML page when you're signed out, not subscribed,
    // or the uploader turned downloads off.
    throw new Error(
      "Scribd sent a webpage instead of the PDF. Either your Scribd sign-in expired (refresh SCRIBD_SESSION_COOKIE in Railway), or this document can't be downloaded — try the Download button on Scribd and drag the file in."
    );
  }

  const dispositionName = filenameFromContentDisposition(
    res.headers.get("content-disposition")
  );
  const title =
    (await fetchScribdTitle(link, cookie)) ??
    (dispositionName
      ? dispositionName
          .replace(/\.pdf$/i, "")
          .replace(/[-_]+/g, " ")
          .trim()
      : null) ??
    (link.slug ? titleFromSlug(link.slug) : `Scribd document ${link.docId}`);
  const safe =
    title
      .replace(/[^a-zA-Z0-9 ._-]/g, "")
      .trim()
      .replace(/\s+/g, " ") || `scribd-${link.docId}`;
  return { buffer, title, fileName: `${safe}.pdf` };
}
