<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## This project

Revenue Mind Video Studio. The product is the shorts module: `src/lib/rm`, `src/components/shorts`, `src/app/api/shorts`, `rm/`, `scripts/rm`. Read `docs/SHORTS.md` first.

- Never add a step that publishes, pays or spends credits without a quote the owner approved in the dashboard.
- Look at rendered frames (Hebrew, cut text, captions, logo) before calling a video good.
- Every path is relative to the project folder, and the folder name has spaces. Pass paths as arguments, never inside a shell string.
- This repository is public: no keys, recordings, faces or client files.
