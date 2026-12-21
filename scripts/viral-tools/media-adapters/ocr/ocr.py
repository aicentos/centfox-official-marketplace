#!/usr/bin/env python3
"""图片文字识别适配器（JSON Lines 协议）。

从 stdin 读取一行 JSON 请求，向 stdout 写出一行 JSON 响应；重依赖只在真正处理请求时导入。
`--self-test` 仅验证协议编解码，不导入任何重依赖并打印 SELF-TEST OK。
缺少依赖时以退出码 2 退出并在 stderr 输出可读错误。

请求：
  {"action": "read", "images": [{"id": "page-1", "path": "/abs/frame.jpg"}]}
响应：
  {"ok": true, "results": [{"id": "page-1", "lines": [{"text": "...", "confidence": 0.97, "box": [x, y, w, h]}]}]}
坐标框为相对画面的 0–1 小数，原点在左上角。
"""
import json
import os
import sys

PROTOCOL = {
    "name": "viral-ocr",
    "version": 1,
    "transport": "jsonl",
    "requestFields": ["action", "images"],
    "responseFields": ["ok", "results"],
    "box": "relative [x, y, w, h] with origin at top-left",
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
    request = decode_message('{"action":"read","images":[{"id":"page-1","path":"frame.jpg"}]}')
    assert request["images"][0]["id"] == "page-1"
    encoded = encode_message(
        {"ok": True, "results": [{"id": "page-1", "lines": [{"text": "示例", "confidence": 0.97, "box": [0.1, 0.2, 0.3, 0.1]}]}]}
    )
    response = json.loads(encoded)
    assert response["results"][0]["lines"][0]["box"] == [0.1, 0.2, 0.3, 0.1]
    assert "\n" not in encoded
    print("SELF-TEST OK")
    return 0


def load_dependencies():
    if os.environ.get("VIRAL_FORCE_MISSING_DEPS"):
        raise RuntimeError("dependencies disabled by VIRAL_FORCE_MISSING_DEPS")
    import cv2  # type: ignore
    import onnxruntime  # type: ignore
    from rapidocr_onnxruntime import RapidOCR  # type: ignore

    return cv2, onnxruntime, RapidOCR


def thread_count():
    raw = os.environ.get("VIRAL_OCR_THREADS", "4").strip()
    try:
        value = int(raw)
    except ValueError:
        value = 4
    return max(1, min(value, 4))


def read_images(request, deps):
    cv2, onnxruntime, RapidOCR = deps
    images = request.get("images")
    if not isinstance(images, list) or not images:
        raise ValueError("`images` must be a non-empty list")
    n = thread_count()
    for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ.setdefault(name, str(n))
    cv2.setNumThreads(n)
    plain_session = onnxruntime.InferenceSession

    def capped_session(*args, **kwargs):
        options = kwargs.get("sess_options") or (args[1] if len(args) > 1 else None) or onnxruntime.SessionOptions()
        options.intra_op_num_threads = n
        options.inter_op_num_threads = 1
        kwargs["sess_options"] = options
        return plain_session(*args[:1], **kwargs)

    onnxruntime.InferenceSession = capped_session
    engine = RapidOCR()
    results = []
    for item in images:
        image_id = str(item.get("id") or "")
        path = str(item.get("path") or "")
        image = cv2.imread(path) if path else None
        if image is None:
            results.append({"id": image_id, "lines": []})
            continue
        height, width = image.shape[:2]
        raw_lines, _ = engine(image)
        lines = []
        for box, text, confidence in raw_lines or []:
            xs = [point[0] for point in box]
            ys = [point[1] for point in box]
            lines.append(
                {
                    "text": str(text),
                    "confidence": round(float(confidence), 3),
                    "box": [
                        round(min(xs) / width, 4),
                        round(min(ys) / height, 4),
                        round((max(xs) - min(xs)) / width, 4),
                        round((max(ys) - min(ys)) / height, 4),
                    ],
                }
            )
        results.append({"id": image_id, "lines": lines})
    return {"ok": True, "results": results}


def main(argv):
    if "--self-test" in argv:
        return self_test()
    if "--protocol" in argv:
        print(encode_message(PROTOCOL))
        return 0
    line = sys.stdin.readline().strip()
    if not line:
        return fail("ocr adapter: 标准输入缺少 JSON 请求")
    try:
        request = decode_message(line)
    except Exception as exc:  # noqa: BLE001
        return fail(f"ocr adapter: 请求不是合法 JSON：{exc}")
    if request.get("action", "read") != "read":
        return fail(f"ocr adapter: 不支持的动作 {request.get('action')}")
    try:
        deps = load_dependencies()
    except Exception as exc:  # noqa: BLE001
        return fail(f"ocr adapter: 缺少依赖 rapidocr-onnxruntime / opencv / onnxruntime，请先安装：{exc}")
    try:
        response = read_images(request, deps)
    except Exception as exc:  # noqa: BLE001
        return fail(f"ocr adapter: 识别失败：{exc}", code=1)
    print(encode_message(response))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
