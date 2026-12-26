"""Free narration on this computer with BlueV3. No account, no credits, nothing leaves the computer.
  speak.py --install          downloads the voice files that are missing (about 0.7 GB) and checks them
  speak.py --check            says whether everything is here
  speak.py --test <out.wav>   reads one Hebrew sentence with an English word and a number
  speak.py <job.json>         {"voice","speed","language","parts":["..."],"out":"folder"} -> 0.wav, 1.wav, ...
Prints one JSON object on the last line."""
import contextlib
import hashlib
import json
import os
import sys
import time
import urllib.request
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOME = os.environ.get("RM_VOICE_DIR") or os.path.join(ROOT, "data", "models", "blue-v3")
FILES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "voice-files.json"), encoding="utf-8"))["files"]
SOURCE = "https://huggingface.co"
TEST = "שלום, זה הקול של הסטודיו. ב-WhatsApp שלחו לנו 25 הודעות היום."
# Everything is already on the disk, so no library asks the network for a file.
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")


def here(f):
    return os.path.join(HOME, *f["to"].split("/"))


def missing():
    return [f for f in FILES if not os.path.isfile(here(f)) or os.path.getsize(here(f)) != f["bytes"]]


def install():
    todo = missing()
    for n, f in enumerate(todo, 1):
        target = here(f)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        part, seen, size = target + ".part", hashlib.sha256(), 0
        sys.stderr.write(f"{n}/{len(todo)} {f['to']} ({f['bytes'] / 1e6:.0f} MB)\n")
        for attempt in range(3):
            seen, size = hashlib.sha256(), 0
            try:
                with urllib.request.urlopen(f"{SOURCE}/{f['repo']}/resolve/{f['rev']}/{f['path']}", timeout=60) as r, open(part, "wb") as w:
                    while chunk := r.read(1 << 20):
                        w.write(chunk)
                        seen.update(chunk)
                        size += len(chunk)
                break
            except OSError as e:
                if attempt == 2:
                    raise RuntimeError(f"{f['to']} did not download: {e}") from e
                time.sleep(3 * (attempt + 1))
        if size != f["bytes"] or ("sha256" in f and seen.hexdigest() != f["sha256"]):
            os.remove(part)
            raise RuntimeError(f"{f['to']} is not the expected file, so it was not kept")
        os.replace(part, target)
    return {"ok": True, "downloaded": len(todo)}


def load(voice):
    lost = missing()
    if lost:
        raise RuntimeError(f"voice files are missing: {', '.join(f['to'] for f in lost[:3])}")
    style = os.path.join(HOME, "voices", f"{voice}.json")
    if not voice.isalpha() or not os.path.isfile(style):
        raise RuntimeError(f"there is no voice called {voice}")
    from blue_onnx import BlueTTS
    return BlueTTS(onnx_dir=os.path.join(HOME, "onnx"), style_json=style, renikud_path=os.path.join(HOME, "frontend", "renikud", "model_int8.onnx"))


def save(file, samples, rate):
    import numpy as np
    pcm = (np.clip(np.asarray(samples, dtype="float32").reshape(-1), -1, 1) * 32767).astype("<i2")
    if not len(pcm):
        raise RuntimeError("a sentence came out empty")
    with wave.open(file, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())
    return len(pcm) / rate


def speak(job):
    t0 = time.time()
    tts = load(job["voice"])
    t1 = time.time()
    os.makedirs(job["out"], exist_ok=True)
    seconds = 0.0
    for i, text in enumerate(job["parts"]):
        samples, rate = tts.synthesize(text, lang=job["language"], speed=float(job.get("speed", 1)))
        seconds += save(os.path.join(job["out"], f"{i}.wav"), samples, rate)
    return {"parts": len(job["parts"]), "seconds": round(seconds, 2), "load": round(t1 - t0, 1), "took": round(time.time() - t1, 1)}


def main():
    a = sys.argv[1:]
    if a[:1] == ["--install"]:
        return install()
    if a[:1] == ["--check"]:
        import blue_onnx  # noqa: F401
        lost = missing()
        if lost:
            raise RuntimeError(f"{len(lost)} voice files are missing")
        return {"ok": True}
    if a[:1] == ["--test"]:
        out = os.path.abspath(a[1])
        r = speak({"voice": "daniel", "language": "he", "parts": [TEST.replace("WhatsApp", "<en>WhatsApp</en>")], "out": out + ".parts"})
        os.replace(os.path.join(out + ".parts", "0.wav"), out)
        os.rmdir(out + ".parts")
        return {**r, "text": TEST}
    with open(a[0], encoding="utf-8") as f:
        return speak(json.load(f))


try:
    # The libraries print notes; the answer has to stay the only thing on the last line.
    with contextlib.redirect_stdout(sys.stderr):
        answer = main()
    sys.stdout.buffer.write(json.dumps(answer, ensure_ascii=False).encode("utf-8"))
except Exception as e:  # noqa: BLE001 - one readable line for the dashboard and the check
    sys.stderr.write(f"\n{type(e).__name__}: {e}"[:1200])
    sys.exit(1)
