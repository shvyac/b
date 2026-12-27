import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fmtStars, fmtDate, fmtAge, esc, renderRepo, renderLite } from "../src/badge.mjs";
import { parseRepos, buildQuery, generate } from "../src/gen.mjs";

test("fmtStars", () => {
  assert.equal(fmtStars(0), "0");
  assert.equal(fmtStars(999), "999");
  assert.equal(fmtStars(1000), "1k");
  assert.equal(fmtStars(1234), "1.2k");
  assert.equal(fmtStars(12345), "12k");
  assert.equal(fmtStars(1250000), "1.2M");
});

test("fmtDate / fmtAge", () => {
  assert.equal(fmtDate("2026-08-09T12:00:00Z"), "2026/08/09");
  const now = new Date("2026-12-27T00:00:00Z");
  assert.equal(fmtAge("2026-12-27T00:00:00Z", now), "today");
  assert.equal(fmtAge("2026-12-24T00:00:00Z", now), "3d");
  assert.equal(fmtAge("2026-09-27T00:00:00Z", now), "3mo");
  assert.equal(fmtAge("2024-12-01T00:00:00Z", now), "2y");
});

test("escape", () => assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&apos;"));

test("renderRepo segments", () => {
  const now = new Date("2026-12-27T00:00:00Z");
  const info = { stars: 1234, forks: 5, archived: false, releaseAt: "2026-08-09T00:00:00Z", commitAt: "2026-12-24T00:00:00Z" };
  const other = renderRepo(info, { owner: "dealii", now });
  assert.match(other, /1\.2k/);
  assert.match(other, /release 2026\/08\/09/);
  assert.match(other, /commit 3d/);
  assert.doesNotMatch(other, /fork 5/);
  assert.match(renderRepo(info, { owner: "shvyac", now }), /fork 5/);
  assert.match(renderRepo({ ...info, releaseAt: null }, { owner: "x", now }), /^((?!release).)*$/s);
  assert.match(renderRepo({ ...info, archived: true }, { owner: "x", now }), /archived/);
  assert.match(renderRepo(null), /n\/a/);
});

test("parseRepos validation", () => {
  assert.deepEqual(parseRepos("# c\na/b\n\na/b\nc-d/e.f_g\n"), ["a/b", "c-d/e.f_g"]);
  for (const bad of ["a", "a/b/c", "../x", "a/..", "a/b c", "a/<b>", 'a/b"x']) {
    assert.throws(() => parseRepos(bad), /invalid repo/, bad);
  }
});

test("buildQuery uses aliases and quoted names", () => {
  const q = buildQuery(["o/r", "x/y"]);
  assert.match(q, /r0: repository\(owner: "o", name: "r"\)/);
  assert.match(q, /r1: repository\(owner: "x", name: "y"\)/);
});

test("generate with mocked GitHub (missing repo -> n/a, batches)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "badge-"));
  const calls = [];
  const fetchFn = async (_url, init) => {
    const q = JSON.parse(init.body).query;
    calls.push(q);
    const data = {
      r0: { stargazerCount: 42, forkCount: 1, isArchived: false, latestRelease: { publishedAt: "2026-01-02T00:00:00Z" }, defaultBranchRef: { target: { committedDate: "2026-12-26T00:00:00Z" } } },
      r1: null,
      r2: { stargazerCount: 7, forkCount: 0, isArchived: false, latestRelease: null, defaultBranchRef: { target: { committedDate: "2026-12-01T00:00:00Z" } } },
    };
    return { ok: true, json: async () => ({ data, errors: [{ type: "NOT_FOUND", path: ["r1"] }] }) };
  };
  const r = await generate(["shvyac/a", "gone/x", "Foo/Bar"], "t", dir, { fetchFn, batch: 3, now: new Date("2026-12-27T00:00:00Z") });
  assert.deepEqual(r, { ok: 2, missing: 1 });
  assert.equal(calls.length, 1);
  assert.match(readFileSync(join(dir, "shvyac/a.svg"), "utf8"), /fork 1/);
  assert.match(readFileSync(join(dir, "gone/x.svg"), "utf8"), /n\/a/);
  assert.ok(existsSync(join(dir, "Foo/Bar.svg")));
  assert.ok(existsSync(join(dir, "new.svg")));
  const lite = readFileSync(join(dir, "_/a.svg"), "utf8");
  assert.match(lite, /fork 1/);
  assert.doesNotMatch(lite, /release|commit/);
  assert.ok(!existsSync(join(dir, "_/Bar.svg")));
});

test("renderLite", () => {
  assert.match(renderLite({ stars: 5, forks: 2 }), /fork 2/);
  assert.match(renderLite(null), /n\/a/);
});

test("fatal API error aborts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "badge-"));
  const fetchFn = async () => ({ ok: true, json: async () => ({ errors: [{ type: "RATE_LIMITED" }] }) });
  await assert.rejects(generate(["a/b"], "t", dir, { fetchFn }), /GraphQL error/);
  const fetch500 = async () => ({ ok: false, status: 502 });
  await assert.rejects(generate(["a/b"], "t", dir, { fetchFn: fetch500 }), /GitHub API 502/);
});
