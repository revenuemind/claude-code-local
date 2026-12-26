# Revenue Mind Video Studio

Turns a topic, a script or a recording into a finished vertical video (1080×1920), with a dashboard to read the script, record the voice, watch, fix and approve, from a computer or a phone. Hebrew first, with full right-to-left support. English works too.

It runs on your own computer. There is no server to rent, and nothing is published or paid for without an approval in the dashboard.

- **Install on Windows:** [READY.md](READY.md)
- **How it works, settings, cost gate:** [docs/SHORTS.md](docs/SHORTS.md)
- **The full editor that is also inside:** [docs/EDITOR.md](docs/EDITOR.md)

| Command | What it does |
|---|---|
| `npm run rm:setup` | Installs or updates everything inside this folder |
| `npm run rm:check` | Says what is installed. Add `-- --video` to make a test video |
| `npm run rm:open` | Starts the studio and opens it in the browser |
| `npm run rm:stop` | Stops it |
| `npm run rm:video -- script.json out.mp4` | Makes one video without the dashboard |
| `npm test` | Automatic tests |

Built with Next.js, an embedded PostgreSQL (PGlite), [HyperFrames](https://www.npmjs.com/package/hyperframes), GSAP, FFmpeg and faster-whisper. Icons: Lucide (ISC). Fonts: Heebo and JetBrains Mono (OFL).
