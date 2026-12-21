#!/usr/bin/env python3
"""语音合成适配器（JSON Lines 协议）。

从 stdin 读取一行 JSON 请求，向 stdout 写出一行 JSON 响应；重依赖只在真正处理请求时导入。
`--self-test` 仅验证协议编解码，不导入任何重依赖并打印 SELF-TEST OK。
缺少依赖或模型配置时以退出码 2 退出并在 stderr 输出可读错误。

请求：
  {"action": "synthesize", "text": "你好", "output": "/abs/out.wav", "voice": "50", "speed": 1.0}
响应：
  {"ok": true, "output": "/abs/out.wav", "sampleRate": 24000, "samples": 12345}
"""
import glob
import json
import os
import sys

PROTOCOL = {
    "name": "viral-tts",
    "version": 1,
    "transport": "jsonl",
    "requestFields": ["action", "text", "output", "voice", "speed"],
    "responseFields": ["ok", "output", "sampleRate", "samples"],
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
    request = decode_message('{"action":"synthesize","text":"你好","output":"out.wav","voice":"50","speed":1.0}')
    assert request["text"] == "你好"
    assert request["speed"] == 1.0
    encoded = encode_message({"ok": True, "output": "out.wav", "sampleRate": 24000, "samples": 4800})
    response = json.loads(encoded)
    assert response["output"] == "out.wav"
    assert response["sampleRate"] == 24000
    assert "\n" not in encoded
    print("SELF-TEST OK")
    return 0


def load_dependencies():
    if os.environ.get("VIRAL_FORCE_MISSING_DEPS"):
        raise RuntimeError("dependencies disabled by VIRAL_FORCE_MISSING_DEPS")
    import sherpa_onnx  # type: ignore
    import soundfile  # type: ignore

    return sherpa_onnx, soundfile


def thread_count():
    raw = os.environ.get("VIRAL_TTS_THREADS", "4").strip()
    try:
        value = int(raw)
    except ValueError:
        value = 4
    return max(1, min(value, 4))


def synthesize(request, deps):
    sherpa_onnx, soundfile = deps
    text = str(request.get("text") or "").strip()
    output = str(request.get("output") or "")
    if not text:
        raise ValueError("`text` is required")
    if not output:
        raise ValueError("`output` path is required")
    model_dir = os.environ.get("VIRAL_TTS_MODEL", "")
    if not os.path.isfile(os.path.join(model_dir, "model.onnx")):
        raise FileNotFoundError("VIRAL_TTS_MODEL 必须指向包含 model.onnx 的模型目录")
    voice = str(request.get("voice") or os.environ.get("VIRAL_TTS_VOICE", "50"))
    speed = float(request.get("speed") or 1.0)
    lexicons = sorted(glob.glob(os.path.join(model_dir, "lexicon-*.txt")))
    config = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                model=os.path.join(model_dir, "model.onnx"),
                voices=os.path.join(model_dir, "voices.bin"),
                tokens=os.path.join(model_dir, "tokens.txt"),
                data_dir=os.path.join(model_dir, "espeak-ng-data"),
                dict_dir=os.path.join(model_dir, "dict"),
                lexicon=",".join(lexicons),
            ),
            num_threads=thread_count(),
            provider="cpu",
        ),
        max_num_sentences=1,
    )
    if not config.validate():
        raise ValueError("模型目录不完整，无法加载")
    engine = sherpa_onnx.OfflineTts(config)
    audio = engine.generate(text, sid=int(voice), speed=speed)
    if len(audio.samples) == 0:
        raise RuntimeError("没有生成音频采样")
    soundfile.write(output, audio.samples, samplerate=audio.sample_rate, subtype="PCM_16")
    return {"ok": True, "output": output, "sampleRate": int(audio.sample_rate), "samples": len(audio.samples)}


def main(argv):
    if "--self-test" in argv:
        return self_test()
    if "--protocol" in argv:
        print(encode_message(PROTOCOL))
        return 0
    line = sys.stdin.readline().strip()
    if not line:
        return fail("tts adapter: 标准输入缺少 JSON 请求")
    try:
        request = decode_message(line)
    except Exception as exc:  # noqa: BLE001
        return fail(f"tts adapter: 请求不是合法 JSON：{exc}")
    if request.get("action", "synthesize") != "synthesize":
        return fail(f"tts adapter: 不支持的动作 {request.get('action')}")
    try:
        deps = load_dependencies()
    except Exception as exc:  # noqa: BLE001
        return fail(f"tts adapter: 缺少依赖 sherpa-onnx / soundfile，请先安装：{exc}")
    try:
        response = synthesize(request, deps)
    except Exception as exc:  # noqa: BLE001
        return fail(f"tts adapter: 合成失败：{exc}")
    print(encode_message(response))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
