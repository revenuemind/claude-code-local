# How the studio makes a short

```
topic / script / recording
   → script with scenes, graphics, sources and post texts   (Claude Code on this computer)
   → YOU approve or fix the script
   → voice: your recording / ElevenLabs after a price approval / none
   → word timing → scenes → layout check → frames → sound → quality checks
   → YOU watch, ask for fixes in your own words, or approve
   → "Ready to publish/<date title>/"  video.mp4, cover.jpg, captions.srt, post.txt
```

Nothing is published. The approval only copies files.

## Parts

| Part | Where | Notes |
|---|---|---|
| Script format | `src/lib/rm/types.ts` | One JSON document, 19 kinds of graphics. Long text is cut to what the layout holds |
| Writer | `src/lib/rm/writer.ts`, `claude.ts` | Runs `claude -p` with web search and page reading only: no files, no shell. `ANTHROPIC_API_KEY` is removed so your plan pays and not an API key. A pasted script can also be split without Claude |
| Templates | `rm/template/`, `scenes.ts`, `template.ts` | Classic style: `tech-story` (graphics, captions, sphere) and `tech-story-avatar` (presenter in the lower part, captions on the seam). 3D style: `depth-story` and `depth-avatar`, the same scenes with `depth.js` and `depth.css` on top |
| Gifts | `gifts.ts` | The next gift in turn goes to the writer, and the last scene then shows the gift exactly as the owner wrote it |
| Timing | `rm/python/transcribe.py`, `align.ts` | faster-whisper with a Hebrew model. Without it, timing follows the pauses in the voice |
| Rendering | `render.ts` | HyperFrames CLI from `node_modules`, one video at a time |
| Checks | `qa.ts` | Size, length, sound level, black frames, cut or covered text, caption pace, match between recording and script, sources |
| Flow and cost gate | `service.ts`, `jobs.ts` | Every paid step stops at a quote, and the approval is for that exact number. One approval pays once |
| Dashboard | `src/components/shorts/` | Texts in `dict.ts` |

## Talking avatar

The avatar is a part you plug in. When a video has its voice, the studio shows what an avatar would cost in Higgsfield credits (2.5 a second in 1080p, 1.5 in 720p, a daily limit in settings). After approval it cuts the voice at pauses into pieces of up to 15 seconds and keeps the motion directions. The clips are made in Higgsfield, and the joined clip is uploaded back to the video. The studio itself never spends credits.

## Access

- The app listens on `127.0.0.1` only. There is one account, opened with a long key in `data/access-key.txt`. The desktop icon and the phone code carry that key.
- Phone: install Tailscale on the computer and the phone, sign in on both with the same account, then press "open phone access" in settings. It uses Tailscale Serve, so only your own devices reach it. It is never opened to the internet.
- To replace the key, stop the studio, delete `data/access-key.txt`, start it again.

## What to back up or move

`data/` (database and key), `storage/` (videos and recordings), `Ready to publish/` and `.env.local`. Copy the folder to another computer or server, run `npm run rm:setup`, and it continues from the same place. On a server set `DATABASE_URL`, `STORAGE_DRIVER=s3` and real accounts instead of `RM_LOCAL` (see [DEPLOYMENT.md](DEPLOYMENT.md)).

## Settings in `.env.local`

| Name | Meaning |
|---|---|
| `PORT` | Default 3090 |
| `CLAUDE_PATH`, `RM_CLAUDE_MODEL` | Which Claude Code to run, and an optional model |
| `RM_WHISPER_DEVICE` | `auto`, `cuda` or `cpu` |
| `RM_WHISPER_MODEL` | Another faster-whisper model |
| `RM_QUALITY` | `looks` (default), `draft` or `delivery` |
| `RM_RENDER_WORKERS` | Browser windows that draw frames at the same time |
| `RM_GPU_ENCODE` | `true` encodes with the graphics card |
| `RM_EXPORT_DIR` | Another place for approved videos |
| `RM_KEEP_WORK` | Keeps the temporary project of each video, for debugging |
