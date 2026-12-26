"""Word timings with faster-whisper, on this computer only. Usage: transcribe.py <audio> <he|en> [model], or --check, or --test.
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


HEBREW = "ivrit-ai/whisper-large-v3-turbo-ct2"
SAMPLE = os.path.join(ROOT, "rm", "samples", "speech-test.wav")


def check():
    """transcribe.py --check: is it installed, can it open a recording, does it see a graphics card."""
    add_cuda_dlls()
    import ctranslate2
    import faster_whisper
    from faster_whisper.audio import decode_audio
    if len(decode_audio(SAMPLE)) < 16000:
        raise RuntimeError("the test recording came out empty")
    gpu = 0
    try:
        gpu = ctranslate2.get_cuda_device_count()
    except Exception:  # noqa: BLE001
        pass
    print(f"faster-whisper {faster_whisper.__version__}, {'graphics card' if gpu else 'processor'}")


def transcribe(audio, language, model_name):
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
            return out
        except Exception as e:  # noqa: BLE001 - report and try the next device
            errors.append(f"{device}: {type(e).__name__}: {str(e)[:300]}")
    raise RuntimeError(" | ".join(errors))


def main():
    args = sys.argv[1:]
    if args[:1] == ["--check"]:
        return check()
    # --test: the short recording in rm/samples goes the same way as a real one, with the Hebrew model.
    if args[:1] == ["--test"]:
        args = [SAMPLE, "en", HEBREW]
    audio, language = args[0], args[1]
    model_name = args[2] if len(args) > 2 and args[2] else HEBREW if language == "he" else "large-v3-turbo"
    out = transcribe(audio, language, model_name)
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))


try:
    main()
except Exception as e:  # noqa: BLE001 - one readable line for the dashboard and the check
    sys.stderr.write(f"{type(e).__name__}: {e}"[:1200])
    sys.exit(1)
