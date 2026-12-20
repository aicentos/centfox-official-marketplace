# 语音转写适配器（ASR）

`asr.py` 把 16 kHz 单声道 16-bit PCM 音频转写为带时间戳的文本片段，用于视频分镜、字幕与配音流程。

## 依赖

仅在真正处理请求时导入：

```bash
python3 -m venv ~/.local/share/viral-asr/venv
~/.local/share/viral-asr/venv/bin/pip install faster-whisper numpy
```

## 协议（JSON Lines）

- 从 stdin 读取**一行** JSON 请求，向 stdout 写出**一行** JSON 响应。
- 请求：

```json
{"action":"transcribe","audio":"/abs/audio.wav","language":"zh"}
```

- 响应：

```json
{"ok":true,"language":"zh","segments":[{"start":0.0,"end":1.2,"text":"第一句字幕"}]}
```

- 出错时向 stderr 输出可读错误；缺少依赖或请求非法时退出码为 `2`，处理失败退出码为 `1`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VIRAL_ASR_MODEL` | `small` | 模型名称，首次使用会下载 |
| `VIRAL_ASR_THREADS` | `4` | 线程数，上限 4 |

## 自检

```bash
python3 scripts/viral-tools/media-adapters/asr/asr.py --self-test
# 输出: SELF-TEST OK
```

`--self-test` 只校验协议编解码，不导入重依赖；`--protocol` 输出协议描述 JSON。
