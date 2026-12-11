# heggria.github.io

Personal studio, open-source projects, interactive experiments, and technical writing: **https://heggria.github.io/**

Built with Astro. Markdown posts live in `src/content/posts/`; Pagefind builds the full-text index. GitHub Actions deploys the static output to GitHub Pages.

## Develop

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Check and build

```sh
pnpm check
node --experimental-strip-types --test src/lib/flow-lab.test.ts
pnpm build
pnpm preview
```

Full-text search is available in the built preview, after Pagefind has generated its index.

## Share cards

Writing posts use a 1200×630 share card at `public/og/writing/<slug>.jpg`. To create cards for new posts:

```sh
pnpm og          # only posts whose card is missing (drafts are skipped)
pnpm og --all    # regenerate every published post's card
```

The generator renders each card in headless Chrome/Chromium from the post's title, description, language and date, using the same per-language date rule as the site (Shanghai time for Chinese posts, US Pacific time for English posts). It needs Chrome or Chromium (or set `CHROME_PATH`) and `sharp`, which is installed with Astro; if `sharp` is unavailable it falls back to Python 3 with Pillow. `--out <dir>` writes elsewhere, and `--slug a,b` limits it to specific posts. It is not part of the CI build, so run it locally and commit the generated images. Cards made earlier by hand can differ slightly (some use shortened titles or custom descriptions), so prefer the default missing-only mode unless you mean to replace them.

## Content

- Keep an article's filename to preserve its `/writing/<id>/` URL. Legacy `/posts/<id>/` URLs redirect to the same article.
- Keep original publication dates when editing old posts. Reading time is estimated from the body.
- `src/data/repositories.json` is a dated public repository inventory, grouped on `/work/` by project, support tooling, archive and fork.
- The site has an RSS feed, sitemap, light/dark themes, article navigation and keyboard-accessible controls.
- `/lab/` contains a local deterministic teaching model of incremental recompute. It makes no model calls or network requests and is not the taskflow product WebUI. The model distinguishes unaffected reuse from unchanged inputs within the transitive recompute frontier (cutoff).
- The same exhibit appears on the homepage and in `/writing/recompute-case-study/`; its controls are excluded from the article search index.

Old articles describe their original technical context. Editorial changes should preserve code, citations and the author's actual claims; do not add invented experiences or results.
