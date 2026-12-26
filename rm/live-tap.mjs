/**
 * Loaded into the render process (node --import) to show the video while it is being built.
 * The renderer sends every captured frame to FFmpeg as a whole picture. This keeps a copy of the
 * newest one in a single file that is overwritten in place, so it costs one small write a second
 * and never fills the disk. If anything here fails, the render goes on without a preview.
 */
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const out = process.env.RM_LIVE_FRAME;
const EVERY = Number(process.env.RM_LIVE_EVERY_MS) || 900;

if (out) {
  let last = 0; let busy = false; let streamed = false;
  const isPicture = (b) => Buffer.isBuffer(b) && b.length > 2000 && ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50));
  // Written beside the file and renamed, so a reader never meets half a picture.
  const put = (write) => {
    busy = true; last = Date.now();
    const done = () => { busy = false; };
    write(`${out}.part`, (e) => (e ? done() : fs.rename(`${out}.part`, out, done)));
  };
  const spawn = cp.spawn;
  cp.spawn = function tapped(...a) {
    const child = spawn.apply(this, a);
    try {
      const args = Array.isArray(a[1]) ? a[1] : [];
      if (args.includes('image2pipe') && child.stdin) {
        const write = child.stdin.write;
        child.stdin.write = function (chunk, ...rest) {
          try { if (!busy && Date.now() - last >= EVERY && isPicture(chunk)) { streamed = true; put((f, cb) => fs.writeFile(f, chunk, cb)); } } catch { /* the render matters more */ }
          return write.call(this, chunk, ...rest);
        };
      }
    } catch { /* the render matters more */ }
    return child;
  };
  syncBuiltinESMExports();

  // Some computers capture to files first and encode later. Then the newest file of the first worker is the frame to show.
  const root = path.dirname(out); let shown = '';
  const newest = (dir) => {
    const names = fs.readdirSync(dir, { withFileTypes: true });
    const pic = names.filter((n) => n.isFile() && /\.(jpe?g|png)$/i.test(n.name)).map((n) => n.name).sort().at(-2); // the last one may still be open
    if (pic) return path.join(dir, pic);
    for (const n of names.filter((x) => x.isDirectory()).map((x) => x.name).sort()) { const f = newest(path.join(dir, n)); if (f) return f; }
    return null;
  };
  const timer = setInterval(() => {
    if (streamed || busy) return;
    try {
      for (const d of fs.readdirSync(root).filter((x) => x.startsWith('work-'))) {
        for (const sub of ['captured-frames', path.join('retry', 'captured-frames'), '']) {
          const at = path.join(root, d, sub);
          if (!sub ? !fs.readdirSync(at).some((x) => /^(capture-attempt|worker)-/.test(x)) : !fs.existsSync(at)) continue;
          const f = sub ? newest(at) : fs.readdirSync(at).filter((x) => /^(capture-attempt|worker)-/.test(x)).sort().map((x) => newest(path.join(at, x))).find(Boolean);
          if (f && f !== shown) { shown = f; put((to, cb) => fs.copyFile(f, to, cb)); return; }
        }
      }
    } catch { /* the folder is being cleaned */ }
  }, 1500);
  timer.unref();
}
