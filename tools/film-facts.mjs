// Makes public/facts/films-1.tsv.gz: one line a film, the best known first, for Circuit's "More like this".
//   node tools/film-facts.mjs            (about 480 requests to this API's own catalogue, a minute and a half)
// Line: TMDB number, year, IMDb rating, genres, cast, directors, story words; tabs between, commas inside.
import { gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.STREAMX_BASE || "https://info.circuittv.link";
const PAGE = 50, LAST = 30000, AT_ONCE = 5, FEWEST = 15000;

export function wordsOf(text) {
  return [...new Set((text || "").toLowerCase().match(/\p{L}{4,}/gu) || [])];
}
const list = (values, most) => (Array.isArray(values) ? values : values ? [values] : []).slice(0, most)
  .map((v) => String(v).replace(/[\s,]+/g, " ").trim()).filter(Boolean).join(",");
const genresOf = (m) => list(m.genres, 6) || list(m.genre, 6);

export function factsFile(metas) {
  const films = new Map();
  for (const m of metas) {
    const number = String(m.moviedb_id ?? "").split(".")[0];
    if (/^\d{1,9}$/.test(number) && !films.has(number) && genresOf(m)) films.set(number, m);
  }
  const seenIn = new Map();
  for (const m of films.values()) for (const w of wordsOf(m.description)) seenIn.set(w, (seenIn.get(w) || 0) + 1);
  const most = Math.max(20, films.size * 0.03);
  return [...films].map(([number, m]) => [
    number,
    (String(m.year || m.releaseInfo || "").match(/\d{4}/) || [""])[0],
    Number(m.imdbRating) > 0 ? m.imdbRating : "",
    genresOf(m), list(m.cast, 6), list(m.director, 3),
    wordsOf(m.description).filter((w) => seenIn.get(w) > 1 && seenIn.get(w) <= most)
      .sort((a, b) => seenIn.get(a) - seenIn.get(b) || (a < b ? -1 : 1)).slice(0, 12).join(","),
  ].join("\t") + "\n").join("");
}

async function page(skip) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(`${BASE}/catalog/movie/top?skip=${skip}`, { signal: AbortSignal.timeout(30000) });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      return (await answer.json()).metas || [];
    } catch (failure) {
      if (attempt === 4) throw new Error(`page ${skip}: ${failure.message}`);
      await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const metas = [];
  for (let skip = 0; skip < LAST; skip += PAGE * AT_ONCE) {
    const pages = await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => page(skip + i * PAGE)));
    metas.push(...pages.flat());
    if (pages.every((p) => p.length === 0)) break;
  }
  const text = factsFile(metas);
  const films = text.split("\n").length - 1;
  if (films < FEWEST) throw new Error(`only ${films} films: the file is left as it was`);
  mkdirSync(new URL("../public/facts/", import.meta.url), { recursive: true });
  const bytes = gzipSync(text, { level: 9 });
  writeFileSync(new URL("../public/facts/films-1.tsv.gz", import.meta.url), bytes);
  console.log(`${films} films, ${Math.round(bytes.length / 1024)} KB`);
}
