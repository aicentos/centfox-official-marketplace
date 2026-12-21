# 图片文字识别适配器（OCR）

`ocr.py` 对图片帧做文字识别，返回文本、置信度与相对坐标框，用于从页面截图、封面与字幕帧提取信息。

## 依赖

仅在真正处理请求时导入：

```bash
python3 -m venv ~/.local/share/viral-ocr/venv
~/.local/share/viral-ocr/venv/bin/pip install rapidocr-onnxruntime opencv-python-headless onnxruntime
```

## 协议（JSON Lines）

- 从 stdin 读取**一行** JSON 请求，向 stdout 写出**一行** JSON 响应。
- 请求：

```json
{"action":"read","images":[{"id":"page-1","path":"/abs/frame.jpg"}]}
```

- 响应：

```json
{"ok":true,"results":[{"id":"page-1","lines":[{"text":"示例","confidence":0.97,"box":[0.1,0.2,0.3,0.1]}]}]}
```

`box` 是相对画面的 `[x, y, w, h]` 小数，原点在左上角。

- 出错时向 stderr 输出可读错误；缺少依赖或请求非法时退出码为 `2`，识别失败退出码为 `1`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `VIRAL_OCR_THREADS` | `4` | 线程数，上限 4，同时写入 onnxruntime 会话配置 |

## 自检

```bash
python3 scripts/viral-tools/media-adapters/ocr/ocr.py --self-test
# 输出: SELF-TEST OK
```

`--self-test` 只校验协议编解码，不导入重依赖；`--protocol` 输出协议描述 JSON。
