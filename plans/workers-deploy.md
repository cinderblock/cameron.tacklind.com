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
- blake.tacklind.com and tacklind.com need the same move; out of scope here
  unless Cameron asks.

## Findings / gotchas

- **Swapping `pages:` for `worker:` in ops would delete the Pages project.**
  Ops sync lists every live Pages project and deletes any not declared in
  config (`cloudflare/src/sync/diff.ts`, "Find deletes"; deletes happen in
  `src/providers/pages.ts` `apply`). A Pages project can only be declared on a
  domain entry (`expand/handlers/pages.ts` throws "pages requires domain
  context"), and that always attaches the domain to it. So there is currently
  no way to say "keep this project, no domain". See open question 2.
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
- ssg-base's `react-router.config.ts` prerenders `/404` and moves it to
  `build/client/404.html`; this repo's has `prerender: true` only, so today
  every unknown path is a soft 404 on Pages. check-build guards this.
- This repo has a `tsconfig` `~/*` alias and a dev-only `?light` override
  (the redesign uses it); ssg-base keeps both. Vite 8 needs
  `resolve: { tsconfigPaths: true }` for the alias in dev.

## Plan / steps

### Phase 0: plan (this step) — **current**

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
5. Reformat everything with oxfmt in its own commit (pure formatting), so the
   real changes stay reviewable.
6. Verify: `bun run fmt:check`, `bun run typecheck`, `bun run test
   --project=chromium`, `bun run build` (incl. check-build), and compare the
   built home page against the current build by screenshot (light and dark).

### Phase 2: deploy config (repo only)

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

### Phase 3: infra (staged, each needs Cameron's yes)

Order chosen so the live site never goes down:

1. **Ops change A — provision the worker** (top-level entry, domain untouched):
   ```yaml
   - worker:
       name: cameron-tacklind-com
       external: true
       provision: true
   ```
   Dry-run, show Cameron, apply on yes.
2. **Workers Builds connection** (dashboard, via the `cloudflare-workers-builds`
   skill): repo `cinderblock/cameron.tacklind.com`, build `bun run build`,
   deploy `bunx wrangler deploy`, non-production `bunx wrangler versions
   upload`, production branch `master`. Set up by Cameron (or by me in the
   browser on his yes).
3. **Verify on workers.dev**: the branch preview URL and, after the merge to
   master, `cameron-tacklind-com.<subdomain>.workers.dev`: home page, `/404`
   status 404 for an unknown path, trailing-slash redirect, assets cached.
4. **Ops change B — move the domain**: `cameron.tacklind.com` entry from
   `pages:` to `worker: { name, external: true, provision: true }` (and drop
   the top-level entry from A), *plus* whatever keeps the Pages project alive
   (open question 2). Dry-run, read the delete/create order, show Cameron,
   apply on yes. Verify the live domain immediately.
5. **Later, on Cameron's word only**: delete the Pages project (ops change C).

### Merge order

`scrolling` → `master` first (the redesign thread's work), then
`workers-deploy` rebased onto `master` and merged. If `scrolling` lands while
this is in progress, rebase `workers-deploy` onto `master` (no force-push of
anything shared; `workers-deploy` is this thread's own branch, and it stays
unpushed until Phase 2 is done). Phase 3 step 3 needs this branch on `master`
for the production deploy, so the cutover waits for both merges.

## Progress log

- [x] Orientation: repo, ssg-base, TWILL, ops worker/pages handlers, redesign thread
- [x] Plan written
- [ ] Cameron's go-ahead on the plan and open questions
- [ ] Phase 1 toolchain
- [ ] Phase 2 deploy config + README
- [ ] Phase 3 A: provision worker (staged → yes → applied)
- [ ] Phase 3: Workers Builds connected
- [ ] Phase 3: verified on workers.dev
- [ ] Phase 3 B: domain moved (staged → yes → applied), live site verified
- [ ] Phase 3 C: Pages project deleted (only when Cameron says)
- [ ] Note the same follow-up for blake.tacklind.com and tacklind.com

## Open questions for the user

1. **Merge order**: OK to wait for `scrolling` → `master` before this merges
   (recommended), or should this go first and the redesign rebase onto it?
2. **Keeping the Pages project after the domain moves** (ops would otherwise
   delete it). Options:
   - (a) *Recommended*: a small ops code change, its own commit, that lets a
     Pages project be declared with no custom domain (e.g. a top-level
     `- pages: cameron-tacklind-com`), so ops keeps it and the URL
     `cameron-tacklind-com.pages.dev` keeps working as a rollback target.
     Also useful for blake/tacklind.com later.
   - (b) Let ops delete the Pages project in the same apply as the cutover
     (no rollback target, simplest).
   - (c) Park it on a spare hostname (e.g. `pages.cameron.tacklind.com`).
     Works with no code change but leaves cruft in DNS.
3. **Icons/OG card**: design a favicon + OG card now with ssg-base's
   `bun run icons`, or keep the site's current (none) and do it later?
4. **Workers Builds setup**: will you click it in the dashboard from my table,
   or do you want me to drive your browser for it (with your yes)?

## Things not to do

- Don't apply ops, touch DNS, or edit Cloudflare without a per-change yes.
- Don't swap `pages:` → `worker:` without handling question 2 (it deletes
  the Pages project).
- Don't push `workers-deploy` while `deploy.yml` still exists if a Pages
  preview deploy isn't wanted.
- Don't rewrite or force-push `scrolling`; it belongs to the redesign thread.
- Don't follow ssg-base's README for deployment (still says Pages).
