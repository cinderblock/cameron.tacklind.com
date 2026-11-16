# Workers deploy + ssg-base toolchain for cameron.tacklind.com

## Goal

Bring cameron.tacklind.com's build and deploy in line with the newer sites
(the TWILL site, built on `ssg-base`):

1. **Toolchain**: React Router 8, Vite 8, TypeScript 7, oxfmt + lefthook,
   `app/site.ts` + `pageMeta()`, `scripts/check-build.ts` (real 404), generated
   icons/OG card. The site's look and content stay the same.
2. **Deploy**: a Cloudflare Worker with static assets only (`wrangler.jsonc`),
   deployed by Workers Builds. The GitHub Actions workflow becomes CI-only.
   Drop `public/CNAME`. Add a README.
3. **Infra**: stage (never apply without a per-change yes) the ops change from
   `pages:` to `worker:`, plus the Workers Builds Git connection settings.
   Cut over with no downtime, keeping the old Pages project until Cameron says
   to delete it.

## Environment / context

- Repo: `cinderblock/cameron.tacklind.com` (public, so Actions are free).
- This worktree: `C:\Users\camer\.t3\worktrees\cameron.tacklind.com\workers-deploy`,
  branch `workers-deploy`, started at `origin/scrolling` (`9607693`).
- Redesign thread (owns `scrolling`):
  t3-thread://v2/ab3781d7-a1dd-4bbb-b3e9-6331e19b7569/5c5b095e-d8b5-4bff-a242-e226486fc69d.
  Settled since 2026-11-10 1:43 PM PST (21:43Z); its worktree
  (`...\t3code-cf2fc5bd`) is clean. `scrolling` is 11 commits ahead of
  `master`; `master`'s 2 extra commits are a link and its revert (net zero).
- Pattern to copy: TWILL site, `C:\Users\camer\.t3\projects\new-twill-website`
  (`wrangler.jsonc`, `.github/workflows/ci.yml`, README "Deployment").
- Template: `C:\Users\camer\git\Personal Projects\ssg-base`. Its README and
  comments still say Pages; follow TWILL for anything deploy-related.
- Ops: `C:\Users\camer\git\Personal Projects\ops`, file
  the tacklind.com file under `cloudflare/config/`. The main ops checkout has other
  threads' uncommitted work; stage only this thread's hunk.
- Current deploy: `.github/workflows/deploy.yml` runs tests, typecheck, build,
  then `wrangler pages deploy build/client --project-name=cameron-tacklind-com`
  on every branch (Direct Upload Pages project).

## Decisions already made (don't re-ask)

- Worker name `cameron-tacklind-com`; static assets only, no Worker script.
- `wrangler.jsonc` matches TWILL: `not_found_handling: "404-page"`,
  `html_handling: "drop-trailing-slash"`, `preview_urls: true`, `workers_dev: true`.
- GitHub workflow becomes CI-only (format, typecheck, Playwright, build).
- Old Pages project stays until Cameron explicitly says to delete it.
- No Cloudflare / DNS / ops apply without Cameron's yes for that exact change.
- `plans/` is tracked in this repo (not gitignored), so this plan is committed.
- blake.tacklind.com and tacklind.com should move to Workers too (Cameron,
  2026-11-15). Separate follow-up, not this thread's branch.
- **No deployment changes yet** (2026-11-15): the redesign needs real photos
  first. Prep everything on `workers-deploy` (Phases 1–2) and draft the ops
  change, but don't push a deploy change, touch ops, Cloudflare or DNS until
  Cameron says go.
- Merge order: `scrolling` → `master` first, then this branch rebased onto it.
- Keeping the Pages project is not a priority: letting the cutover delete it
  (option b) is fine *if downtime stays low*. So no ops code change; the
  dry-run order of the cutover apply is what matters.
- Favicon + OG card: yes, done before release (Phase 1 step 4).
- Workers Builds setup: Claude drives Cameron's browser (with a yes at the
  time), using the `cloudflare-workers-builds` skill.

## Findings / gotchas

- **Swapping `pages:` for `worker:` in ops would delete the Pages project.**
  Ops sync lists every live Pages project and deletes any not declared in
  config (`cloudflare/src/sync/diff.ts`, "Find deletes"; deletes happen in
  `src/providers/pages.ts` `apply`). A Pages project can only be declared on a
  domain entry (`expand/handlers/pages.ts` throws "pages requires domain
  context"), and that always attaches the domain to it. So there is currently
  no way to say "keep this project, no domain". Cameron accepted the delete.
- The worker can be provisioned without touching the domain: a top-level
  `- worker: { name, external: true, provision: true }` entry (the form used
  in `config/clients/julie.yaml`) creates the empty worker only. That lets
  Workers Builds deploy and be verified on `*.workers.dev` while the domain
  still points at Pages.
- Attaching a worker custom domain is `client.workers.domains.update`
  (`src/providers/workers.ts` `attachDomain`) with no override flag, while the
  Pages custom domain has its own proxied CNAME. Whether one apply removes the
  Pages domain + CNAME before attaching the worker domain, and how long the gap
  is, must be read off the dry run before applying. `*.tacklind.com` is covered
  by the zone's universal cert, so the worker's cert should not add delay.
- **lefthook installs into the shared `.git/hooks`** of the main checkout,
  so every worktree (including the redesign's) gets the pre-commit hook as
  soon as anyone runs `bun install` here. Removed the hooks it wrote on
  2026-11-15; use `bun install --ignore-scripts` in this worktree until this
  branch is on `master`.
- lucide-react 1.x removed the brand icons the home page uses (`Github`,
  `Linkedin`, `Facebook`, `Instagram`); pinned `~0.577.0` (last 0.x).
- First Playwright run after the upgrade logs `Failed to fetch dynamically
  imported module ... entry.client.tsx` while Vite optimizes deps; gone on the
  next run, tests pass either way.
- Screenshot check (light/dark × desktop/mobile, every section) against the
  pre-upgrade build: ≤10 px differ per shot (anti-aliasing). Script:
  scratchpad `shots.ts` (copy into `scripts/` to run so it finds Playwright).
- `wrangler dev` checked locally: `/` 200, `/no-such-page` 404 with the
  not-found page, `/index.html` 307 → `/`.
- TWILL's CI has no runs to prove Playwright 1.64 on `ubuntu-latest`, so
  `ci.yml` keeps the `ubuntu-24.04` pin.
- ssg-base's `react-router.config.ts` prerenders `/404` and moves it to
  `build/client/404.html`; this repo's has `prerender: true` only, so today
  every unknown path is a soft 404 on Pages. check-build guards this.
- This repo has a `tsconfig` `~/*` alias and a dev-only `?light` override
  (the redesign uses it); ssg-base keeps both. Vite 8 needs
  `resolve: { tsconfigPaths: true }` for the alias in dev.

## Plan / steps

### Phase 0: plan — done

### Phase 1 — done (prep, on `workers-deploy`)

### Phase 1: toolchain (repo only, no infra)

1. Bump deps to ssg-base's versions (React Router 8.5, Vite 8.3, TS 7,
   Playwright 1.64, `@types/*`), keep `lucide-react` and Radix (bump to
   current). Drop `@types/bun` only if nothing needs it
   (`scripts/build-claude-activity.ts` probably does; keep it then).
2. Copy over config: `.oxfmtrc.json`, `lefthook.yml`, `prepare` script,
   `fmt`/`fmt:check`, `.gitattributes` (`* text=auto`), `.wrangler/` in
   `.gitignore`, `vite.config.ts` `tsconfigPaths`, `react-router.config.ts`
   (404 prerender + rename), `scripts/check-build.ts` (wording from TWILL).
3. Add `app/site.ts` (`SITE` = name/url/description for
   cameron.tacklind.com) and move `home.tsx`/`404.tsx` meta to `pageMeta()`.
   Keep the existing title and description text.
4. Icons/OG: add `scripts/icons.ts`, `public/favicon.svg`, `assets/og.svg` and
   the generated PNGs, *if* Cameron wants a favicon/OG card designed now (open
   question 3). Otherwise leave it as a follow-up.
5. **Deferred**: the repo-wide oxfmt reformat. It touches files the redesign
   is still changing (`home.tsx`, `global.css`, the heatmap, the redesign
   plan), so doing it now guarantees rebase conflicts. Do it right after
   rebasing onto `master` (step in Merge order), as its own commit. Until
   then `bun run fmt:check` fails on those 11 files; CI only runs on
   `master` and PRs, so nothing runs it yet.
6. Verify: `bun run fmt:check`, `bun run typecheck`, `bun run test
   --project=chromium`, `bun run build` (incl. check-build), and compare the
   built home page against the current build by screenshot (light and dark).

### Phase 2: deploy config (repo only) — done

1. `wrangler.jsonc` (copy of TWILL's, name `cameron-tacklind-com`), `wrangler`
   devDependency, `preview` script → `wrangler dev`.
2. Replace `deploy.yml` with TWILL-style `ci.yml` (push to master, PRs,
   dispatch). Keep the `ubuntu-24.04` pin only if Playwright 1.64 still can't
   install on `ubuntu-latest` (check; TWILL uses latest).
3. Delete `public/CNAME` (a GitHub Pages leftover).
4. Write `README.md`: dev, scripts, deployment (Workers Builds table),
   cutover state.
5. Don't push yet: pushing today runs the old `deploy.yml`, which deploys a
   Pages preview. Once `deploy.yml` is gone, a push only runs free CI.

### Phase 3: infra (drafted, nothing applied; each step needs Cameron's yes)

Order chosen so the live site keeps working until one short swap:

1. **Ops change A: provision the worker.** In
   the tacklind.com file under `cloudflare/config/`, append (domain untouched):

   ```yaml
   # Static site, deployed by Workers Builds from cinderblock/cameron.tacklind.com.
   # Provisioned ahead of the cutover; the domain still points at Pages.
   - worker:
       name: cameron-tacklind-com
       external: true
       provision: true
   ```

   Dry run must show exactly one create: `worker cameron-tacklind-com`.
2. **Workers Builds connection.** Claude drives Cameron's browser on his yes
   (he asked for that; the skill's default is that the user clicks). Check
   GitHub app repo access first: https://github.com/settings/installations →
   Configure on "Cloudflare Workers and Pages" → the repo is covered.
   Settings page (account ID from the skill for cinderblock projects; confirm
   it's the account holding the tacklind.com zone):
   https://dash.cloudflare.com/c5987fbfdbb396ef3121459c26125cc0/workers/services/view/cameron-tacklind-com/production/settings
   → **Build** → **Connect**.

   | Setting | Value |
   | --- | --- |
   | Git account | `cinderblock` |
   | Repository | `cameron.tacklind.com` |
   | Production branch | `master` |
   | Disable builds | off |
   | Build command | `bun run build` |
   | Deploy command | `bunx wrangler deploy` |
   | Preview command (non-production branch deploy command) | `bunx wrangler versions upload` |
   | Enable preview builds (non-production branch builds) | on |
   | Advanced: Path (root directory) | `/` |
   | Advanced: API token (dropdown) | the existing `Workers Builds - …` token |
   | Advanced: Variables | none |
   | Advanced: Build caching | on |

   Saving doesn't build; the next push does. Check with
   `cd ~/git/Personal Projects/ops/cloudflare && bun builds cameron-tacklind-com`
   and the `Workers Builds: cameron-tacklind-com` check run on the commit.
3. **Verify on workers.dev** (still no domain change): home 200, unknown path
   404 with the not-found page, `/og.png` and `/favicon.svg` 200, page matches
   the live site. A provisioned-but-never-deployed worker answers 503.
4. **Ops change B: move the domain.** Replace the `cameron.tacklind.com`
   entry and drop the top-level entry from A:

   ```diff
    - domain: cameron.tacklind.com
   -  pages: cameron-tacklind-com
   +  # Static site, deployed by Workers Builds from cinderblock/cameron.tacklind.com.
   +  worker:
   +    name: cameron-tacklind-com
   +    external: true
   +    provision: true
      email: cameron@tacklind.com
   ```

   Expected dry run: delete `pages-domain cameron.tacklind.com`, delete the
   Pages CNAME, delete `pages-project cameron-tacklind-com` (accepted), create
   `worker-domain cameron.tacklind.com`. Sync applies all deletes, then
   creates (`src/sync/index.ts` Phase 8), so the gap is the few seconds
   between them; `*.tacklind.com` is on the zone's universal cert. Verify the
   live domain right after (home 200, unknown path 404, `cf-ray`/no
   `x-pages` style headers from Pages).
   **Risk**: if the worker-domain create fails after the deletes, the site is
   down and there's no Pages project to fall back to. Mitigation: step 3
   must pass first; on failure, attach the domain to the worker from the
   dashboard (with Cameron's yes) and fix ops after.
5. After cutover: drop the README "Migration status" section, and run the
   same move for blake.tacklind.com and tacklind.com (separate work).

### Merge order

Current step: **waiting for photos on `scrolling` and its merge to `master`.**
Then: rebase `workers-deploy` onto `master` (it is unpushed, so no force),
run `bun run fmt` and commit the reformat, rerun every check and the
screenshot comparison, open a PR (CI is free, public repo), merge on
Cameron's yes, then Phase 3.

`scrolling` → `master` first (the redesign thread's work), then
`workers-deploy` rebased onto `master` and merged. If `scrolling` lands while
this is in progress, rebase `workers-deploy` onto `master` (no force-push of
anything shared; `workers-deploy` is this thread's own branch, and it stays
unpushed until Phase 2 is done). Phase 3 step 3 needs this branch on `master`
for the production deploy, so the cutover waits for both merges.

## Progress log

- [x] Orientation: repo, ssg-base, TWILL, ops worker/pages handlers, redesign thread
- [x] Plan written
- [x] Cameron's answers (2026-11-15): prep only, no deploy changes yet
- [x] Phase 1 toolchain (`bf86962`, `cee16b6`, `82e9268`, `d20a3da`); reformat deferred
- [x] Phase 2 deploy config + README (`04f7087`)
- [x] Ops changes A and B and Workers Builds table drafted (this file)
- [ ] Rebase onto master after the redesign merges, then oxfmt reformat commit
- [ ] PR + merge to master
- [ ] Phase 3 A: provision worker (staged → yes → applied)
- [ ] Phase 3: Workers Builds connected
- [ ] Phase 3: verified on workers.dev
- [ ] Phase 3 B: domain moved (staged → yes → applied), live site verified
- [ ] Note the same follow-up for blake.tacklind.com and tacklind.com

## Open questions for the user

- None open. Waiting on Cameron's go for the cutover (after photos land on
  `scrolling` and it merges).

## Things not to do

- Don't apply ops, touch DNS, or edit Cloudflare without a per-change yes.
- Don't apply the cutover without reading the dry-run's delete/create order
  first (it also deletes the Pages project; keep the gap short).
- Don't push `workers-deploy` while `deploy.yml` still exists if a Pages
  preview deploy isn't wanted.
- Don't rewrite or force-push `scrolling`; it belongs to the redesign thread.
- Don't follow ssg-base's README for deployment (still says Pages).
