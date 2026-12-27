// SVG badge rendering (no dependencies).
// One badge per repository: [★ stars] [fork N] [release YYYY/MM/DD] [commit 3d]

const FONT = "Verdana,DejaVu Sans,sans-serif";
const H = 20;

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
}

export function fmtStars(n) {
  if (n < 1000) return String(n);
  if (n < 10000) return (Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "") + "k";
  if (n < 1000000) return Math.floor(n / 1000) + "k";
  return (Math.floor(n / 100000) / 10).toFixed(1).replace(/\.0$/, "") + "M";
}

export function fmtDate(iso) {
  const d = new Date(iso);
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}`;
}

export function fmtAge(iso, now = new Date()) {
  const days = Math.floor((now - new Date(iso)) / 86400000);
  if (days <= 0) return "today";
  if (days < 31) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

// Approximate text width for 11px Verdana-like fonts.
export function textWidth(s) {
  let w = 0;
  for (const ch of s) {
    if ("il.,:;|!'/ ".includes(ch)) w += 3.6;
    else if ("mwMW".includes(ch)) w += 9.5;
    else if (/[A-Z]/.test(ch)) w += 7.6;
    else w += 6.6;
  }
  return Math.ceil(w);
}

const STAR_PATH =
  "M5 0.5l1.4 3.1 3.4.4-2.5 2.3.7 3.3L5 7.9 2 9.6l.7-3.3L.2 4l3.4-.4z";

// segs: [{text, bg, star?}]
export function renderSegments(segs) {
  let x = 0;
  const parts = [];
  const widths = segs.map((s) => textWidth(s.text) + 12 + (s.star ? 12 : 0));
  const total = widths.reduce((a, b) => a + b, 0);
  segs.forEach((s, i) => {
    const w = widths[i];
    parts.push(`<rect x="${x}" width="${w}" height="${H}" fill="${s.bg}"/>`);
    let tx = x + 6;
    if (s.star) {
      parts.push(`<path transform="translate(${x + 5} 5)" d="${STAR_PATH}" fill="#f5c518"/>`);
      tx += 12;
    }
    parts.push(
      `<text x="${tx}" y="14" fill="#fff" font-family="${FONT}" font-size="11">${esc(s.text)}</text>`
    );
    x += w;
  });
  const label = segs.map((s) => s.text).join(" ");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${H}" role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title>` +
    `<clipPath id="r"><rect width="${total}" height="${H}" rx="3"/></clipPath>` +
    `<g clip-path="url(#r)">${parts.join("")}</g></svg>`
  );
}

const GRAY = "#555";
const BLUE = "#2f6fdb";
const GREEN = "#3a9a4b";
const MUTED = "#9f9f9f";
const RED = "#d93a3a";

// info: {stars, forks, archived, releaseAt|null, commitAt|null} or null (not found)
export function renderRepo(info, { owner, now = new Date() } = {}) {
  if (!info) return renderSegments([{ text: "n/a", bg: MUTED }]);
  const segs = [{ text: fmtStars(info.stars), bg: GRAY, star: true }];
  if (owner && owner.toLowerCase() === "shvyac") segs.push({ text: `fork ${info.forks}`, bg: "#6a6a6a" });
  if (info.releaseAt) segs.push({ text: `release ${fmtDate(info.releaseAt)}`, bg: BLUE });
  if (info.commitAt) segs.push({ text: `commit ${fmtAge(info.commitAt, now)}`, bg: GREEN });
  if (info.archived) segs.push({ text: "archived", bg: MUTED });
  return renderSegments(segs);
}

// Lite variant for the "shvyac's awesome lists" section: stars + forks only.
export function renderLite(info) {
  if (!info) return renderSegments([{ text: "n/a", bg: MUTED }]);
  return renderSegments([
    { text: fmtStars(info.stars), bg: GRAY, star: true },
    { text: `fork ${info.forks}`, bg: "#6a6a6a" },
  ]);
}

export function renderNew() {
  return renderSegments([{ text: "NEW", bg: RED }]);
}
