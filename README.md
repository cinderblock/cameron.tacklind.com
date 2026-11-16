# cameron.tacklind.com

Cameron Tacklind's personal site. A static site built with React Router
(prerendered, no server) and Vite, on the
[ssg-base](https://github.com/cinderblock/ssg-base) template.

## Development

```sh
bun install
bun run dev
```

| Script              | What it does                                                          |
| ------------------- | --------------------------------------------------------------------- |
| `bun run dev`       | Dev server on port 5173 (add `?light` to force light mode)            |
| `bun run build`     | Static build to `build/client`, then checks the 404 page              |
| `bun run preview`   | Serves the build the way Cloudflare will (`wrangler dev`)             |
| `bun run test`      | Playwright tests (starts the dev server)                              |
| `bun run typecheck` | Route type generation, then `tsc`                                     |
| `bun run fmt`       | Formats everything with oxfmt (`fmt:check` only checks)               |
| `bun run icons`     | Renders the favicon PNGs and the social card from their SVGs          |
| `bun run activity`  | Rebuilds `app/data/claude-activity.json` (local only, see the script) |

A lefthook pre-commit hook checks formatting of staged files (installed by
`bun install`).

Site-wide facts (name, URL, description) live in `app/site.ts`; pages build
their title, description, canonical link and social card with `pageMeta()`.
The icon is `public/favicon.svg` and the social card is `assets/og.svg`;
after editing either, run `bun run icons` and commit the PNGs it writes.

## Deployment

The site is a Cloudflare Worker with static assets only (`wrangler.jsonc`, no
Worker script), deployed by **Workers Builds** from git:

| Setting                              | Value                           |
| ------------------------------------ | ------------------------------- |
| Build command                        | `bun run build`                 |
| Deploy command                       | `bunx wrangler deploy`          |
| Non-production branch deploy command | `bunx wrangler versions upload` |
| Production branch                    | `master`                        |

Every non-production branch gets its own `*.workers.dev` preview URL.

- Unknown paths get `build/client/404.html` with a real 404
  (`not_found_handling: "404-page"`); `bun run build` fails if that page is
  missing or wrong (`scripts/check-build.ts`).
- `/about/` would redirect to `/about` (`html_handling: "drop-trailing-slash"`).
- The domain, the Worker's existence and its custom-domain binding are managed
  in the [ops repo](https://github.com/cinderblock/ops)
  (the tacklind.com file under `cloudflare/config/`).

GitHub Actions (`.github/workflows/ci.yml`) only checks the code: format,
types, Playwright tests and the build. It deploys nothing.

### Migration status

The live site is still served by the old Cloudflare Pages project
`cameron-tacklind-com`, uploaded by the previous GitHub Actions workflow. The
move to Workers is planned in [`plans/workers-deploy.md`](plans/workers-deploy.md);
remove this section once the domain points at the Worker.
