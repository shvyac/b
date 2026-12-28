// Generate badge SVGs for every owner/repo listed in repos.txt and repos/*.txt.
// Usage: GITHUB_TOKEN=... node src/gen.mjs [repos.txt] [outDir]
import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { renderRepo, renderLite, renderNew } from "./badge.mjs";

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function parseRepos(text) {
  const out = new Set();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!REPO_RE.test(line) || line.includes("..")) throw new Error(`invalid repo: ${line}`);
    out.add(line);
  }
  return [...out];
}

const FIELDS = `stargazerCount forkCount isArchived
  latestRelease { publishedAt }
  defaultBranchRef { target { ... on Commit { committedDate } } }`;

export function buildQuery(repos) {
  const body = repos
    .map((r, i) => {
      const [o, n] = r.split("/");
      return `r${i}: repository(owner: ${JSON.stringify(o)}, name: ${JSON.stringify(n)}) { ${FIELDS} }`;
    })
    .join("\n");
  return `query { ${body} }`;
}

export function toInfo(node) {
  if (!node) return null;
  return {
    stars: node.stargazerCount,
    forks: node.forkCount,
    archived: node.isArchived,
    releaseAt: node.latestRelease?.publishedAt ?? null,
    commitAt: node.defaultBranchRef?.target?.committedDate ?? null,
  };
}

async function fetchBatch(repos, token, fetchFn) {
  const res = await fetchFn("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "shvyac-badges" },
    body: JSON.stringify({ query: buildQuery(repos) }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  const json = await res.json();
  // "NOT_FOUND" errors are expected for missing repos (data[alias] === null); anything else is fatal.
  const fatal = (json.errors || []).filter((e) => e.type !== "NOT_FOUND");
  if (fatal.length || !json.data) throw new Error("GraphQL error: " + JSON.stringify(fatal).slice(0, 300));
  return repos.map((_, i) => toInfo(json.data[`r${i}`]));
}

export async function generate(repos, token, outDir, { fetchFn = fetch, batch = 40, now = new Date() } = {}) {
  let ok = 0, missing = 0;
  for (let i = 0; i < repos.length; i += batch) {
    const slice = repos.slice(i, i + batch);
    const infos = await fetchBatch(slice, token, fetchFn);
    slice.forEach((r, j) => {
      const file = join(outDir, `${r}.svg`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, renderRepo(infos[j], { owner: r.split("/")[0], now }));
      if (r.split("/")[0].toLowerCase() === "shvyac") {
        // "_" cannot be a GitHub username, so _/<repo>.svg never collides with a real owner.
        const lite = join(outDir, "_", `${r.split("/")[1]}.svg`);
        mkdirSync(dirname(lite), { recursive: true });
        writeFileSync(lite, renderLite(infos[j]));
      }
      infos[j] ? ok++ : missing++;
    });
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "new.svg"), renderNew());
  writeFileSync(join(outDir, "index.html"), "<!doctype html><meta charset=utf-8><title>b</title>badge host for shvyac awesome lists\n");
  return { ok, missing };
}

if (process.argv[1] && process.argv[1].endsWith("gen.mjs")) {
  const [file = "repos.txt", outDir = "dist"] = process.argv.slice(2);
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is required");
  // repos.txt (if present) plus every repos/*.txt next to it; parseRepos dedupes via Set.
  const dir = join(dirname(file), "repos");
  const files = [file, ...(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".txt")).sort().map((f) => join(dir, f)) : [])];
  const text = files.filter((f) => existsSync(f)).map((f) => readFileSync(f, "utf8")).join("\n");
  const repos = parseRepos(text);
  const r = await generate(repos, token, outDir);
  console.log(`generated ${r.ok} badges, ${r.missing} missing (n/a)`);
}
