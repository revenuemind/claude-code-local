"""Word timings with faster-whisper, on this computer only. Usage: transcribe.py <audio> <he|en> [model]
Prints one JSON object: {"language", "duration", "device", "model", "words": [{"text","start","end"}]} (ms)."""
import json
import os
import sys

# The model stays inside the project folder (data/models), so the whole studio can be moved as one folder.
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("HF_HOME", os.path.join(ROOT, "data", "models"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")


def add_cuda_dlls():
    """pip's nvidia-* wheels keep their DLLs inside site-packages; Windows has to be told where."""
    if os.name != "nt":
        return
    import site
    for base in site.getsitepackages():
        root = os.path.join(base, "nvidia")
        if not os.path.isdir(root):
            continue
        for pkg in os.listdir(root):
            d = os.path.join(root, pkg, "bin")
            if os.path.isdir(d):
                os.add_dll_directory(d)
                os.environ["PATH"] = d + os.pathsep + os.environ.get("PATH", "")


def check():
    """transcribe.py --check [load]: is it installed, does it see a graphics card, and (load) fetch the Hebrew model."""
    add_cuda_dlls()
    import ctranslate2
    import faster_whisper
    gpu = 0
    try:
        gpu = ctranslate2.get_cuda_device_count()
    except Exception:  # noqa: BLE001
        pass
    if "load" in sys.argv:
        faster_whisper.download_model("ivrit-ai/whisper-large-v3-turbo-ct2")
    print(f"faster-whisper {faster_whisper.__version__}, {'graphics card' if gpu else 'processor'}")


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--check":
        return check()
    audio, language = sys.argv[1], sys.argv[2]
    default = "ivrit-ai/whisper-large-v3-turbo-ct2" if language == "he" else "large-v3-turbo"
    model_name = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] else default
    add_cuda_dlls()
    from faster_whisper import WhisperModel

    def run(device, compute):
        model = WhisperModel(model_name, device=device, compute_type=compute)
        segments, info = model.transcribe(audio, language=language, word_timestamps=True, vad_filter=True, beam_size=5, condition_on_previous_text=False)
        words = []
        for s in segments:
            for w in s.words or []:
                t = w.word.strip()
                if t:
                    words.append({"text": t, "start": round(w.start * 1000), "end": round(w.end * 1000)})
        return {"language": info.language, "duration": round(info.duration * 1000), "device": device, "model": model_name, "words": words}

    # A GTX 1070 (Pascal) has no fast float16, so int8_float32 is the right type there. Any GPU problem falls back to the processor.
    want = os.environ.get("RM_WHISPER_DEVICE", "auto")
    errors = []
    for device, compute in ([] if want == "cpu" else [("cuda", "int8_float32")]) + ([] if want == "cuda" else [("cpu", "int8")]):
        try:
            out = run(device, compute)
            if errors:
                out["note"] = "; ".join(errors)
            sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))
            return
        except Exception as e:  # noqa: BLE001 - report and try the next device
            errors.append(f"{device}: {type(e).__name__}: {str(e)[:300]}")
    sys.stderr.write("\n".join(errors))
    sys.exit(1)


main()
