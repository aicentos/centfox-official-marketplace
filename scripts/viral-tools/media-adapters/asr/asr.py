#!/usr/bin/env python3
"""语音转写适配器（JSON Lines 协议）。

从 stdin 读取一行 JSON 请求，向 stdout 写出一行 JSON 响应；重依赖只在真正处理请求时导入。
`--self-test` 仅验证协议编解码，不导入任何重依赖并打印 SELF-TEST OK。
缺少依赖时以退出码 2 退出并在 stderr 输出可读错误。

请求：
  {"action": "transcribe", "audio": "/abs/audio.wav", "language": "zh"}
响应：
  {"ok": true, "language": "zh", "segments": [{"start": 0.0, "end": 1.2, "text": "..."}]}
"""
import json
import os
import sys
import wave

PROTOCOL = {
    "name": "viral-asr",
    "version": 1,
    "transport": "jsonl",
    "requestFields": ["action", "audio", "language"],
    "responseFields": ["ok", "language", "segments"],
}


def encode_message(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def decode_message(line):
    value = json.loads(line)
    if not isinstance(value, dict):
        raise ValueError("request must be a JSON object")
    return value


def fail(message, code=2):
    print(message, file=sys.stderr)
    return code


def self_test():
    request = decode_message('{"action":"transcribe","audio":"sample.wav","language":"zh"}')
    assert request["audio"] == "sample.wav"
    assert request["action"] == "transcribe"
    encoded = encode_message({"ok": True, "language": "zh", "segments": [{"start": 0.0, "end": 0.5, "text": "示例"}]})
    response = json.loads(encoded)
    assert response["ok"] is True
    assert response["segments"][0]["text"] == "示例"
    assert "\n" not in encoded
    print("SELF-TEST OK")
    return 0


def load_dependencies():
    if os.environ.get("VIRAL_FORCE_MISSING_DEPS"):
        raise RuntimeError("dependencies disabled by VIRAL_FORCE_MISSING_DEPS")
    import numpy  # type: ignore
    from faster_whisper import WhisperModel  # type: ignore

    return numpy, WhisperModel


def thread_count():
    raw = os.environ.get("VIRAL_ASR_THREADS", "4").strip()
    try:
        value = int(raw)
    except ValueError:
        value = 4
    return max(1, min(value, 4))


def transcribe(request, deps):
    numpy, WhisperModel = deps
    audio_path = str(request.get("audio") or "")
    if not audio_path:
        raise ValueError("`audio` path is required")
    for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ.setdefault(name, str(thread_count()))
    with wave.open(audio_path, "rb") as wf:
        if wf.getframerate() != 16000 or wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise ValueError("audio must be 16 kHz, mono, 16-bit PCM")
        samples = numpy.frombuffer(wf.readframes(wf.getnframes()), dtype=numpy.int16).astype(numpy.float32) / 32768.0
    model = WhisperModel(
        os.environ.get("VIRAL_ASR_MODEL", "small"),
        device="cpu",
        compute_type="int8",
        cpu_threads=thread_count(),
    )
    language = request.get("language") or None
    segments_iter, info = model.transcribe(samples, language=language, word_timestamps=True, vad_filter=True, beam_size=5)
    segments = []
    for segment in segments_iter:
        text = (segment.text or "").strip()
        if not text:
            continue
        segments.append({"start": round(float(segment.start), 3), "end": round(float(segment.end), 3), "text": text})
    return {"ok": True, "language": getattr(info, "language", language or ""), "segments": segments}


def main(argv):
    if "--self-test" in argv:
        return self_test()
    if "--protocol" in argv:
        print(encode_message(PROTOCOL))
        return 0
    line = sys.stdin.readline().strip()
    if not line:
        return fail("asr adapter: 标准输入缺少 JSON 请求")
    try:
        request = decode_message(line)
    except Exception as exc:  # noqa: BLE001
        return fail(f"asr adapter: 请求不是合法 JSON：{exc}")
    if request.get("action", "transcribe") != "transcribe":
        return fail(f"asr adapter: 不支持的动作 {request.get('action')}")
    try:
        deps = load_dependencies()
    except Exception as exc:  # noqa: BLE001
        return fail(f"asr adapter: 缺少依赖 faster-whisper / numpy，请先安装：{exc}")
    try:
        response = transcribe(request, deps)
    except Exception as exc:  # noqa: BLE001
        return fail(f"asr adapter: 转写失败：{exc}", code=1)
    print(encode_message(response))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
