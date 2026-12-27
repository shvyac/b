# b — compact repo badges

One small SVG per repository, used by [shvyac's awesome lists](https://github.com/shvyac?tab=repositories&q=awesome).

```md
![](https://shvyac.github.io/b/OWNER/REPO.svg)   <!-- ★ stars · release date · last commit -->
![](https://shvyac.github.io/b/new.svg)          <!-- NEW -->
```

- `src/gen.mjs` reads `repos.txt`, queries the GitHub GraphQL API in batches, and writes `dist/OWNER/REPO.svg`.
- A GitHub Actions workflow rebuilds and deploys everything to GitHub Pages every day (03:17 UTC) and on every push.
- Repos owned by `shvyac` also show a fork count. Archived repos show `archived`; missing repos show `n/a`.
- Add a repo by appending `owner/repo` to `repos.txt` (the case must match the URL used in the README).

Run the tests with `node --test test/*.test.mjs`.
