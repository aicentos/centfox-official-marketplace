# 语音合成适配器（TTS）

`tts.py` 把文案合成为 16-bit PCM WAV 音频，用于短视频配音、旁白与口播镜头。

## 依赖与模型

仅在真正处理请求时导入：

```bash
python3 -m venv ~/.local/share/viral-tts/venv
~/.local/share/viral-tts/venv/bin/pip install sherpa-onnx soundfile
```

模型目录需包含 `model.onnx`、`voices.bin`、`tokens.txt`、`espeak-ng-data/`、`dict/` 与可选 `lexicon-*.txt`，通过 `VIRAL_TTS_MODEL` 指向该目录。

## 协议（JSON Lines）

- 从 stdin 读取**一行** JSON 请求，向 stdout 写出**一行** JSON 响应。
- 请求：

```json
{"action":"synthesize","text":"你好，欢迎收看。","output":"/abs/out.wav","voice":"50","speed":1.0}
```

- 响应：

```json
{"ok":true,"output":"/abs/out.wav","sampleRate":24000,"samples":12345}
```

- 出错时向 stderr 输出可读错误；缺少依赖、模型配置或请求非法时退出码为 `2`，合成失败退出码为 `1`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VIRAL_TTS_MODEL` | （必填） | 模型目录，需含 `model.onnx` |
| `VIRAL_TTS_VOICE` | `50` | 默认说话人编号 |
| `VIRAL_TTS_THREADS` | `4` | 线程数，上限 4 |

## 自检

```bash
python3 scripts/viral-tools/media-adapters/tts/tts.py --self-test
# 输出: SELF-TEST OK
```

`--self-test` 只校验协议编解码，不导入重依赖；`--protocol` 输出协议描述 JSON。
