"""Classify one JPEG supplied on stdin using the locally installed Food-101 model."""
import io
import json
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

model_dir = Path(__file__).resolve().parent / "model"
processor = json.loads((model_dir / "preprocessor_config.json").read_text())
labels = json.loads((model_dir / "config.json").read_text())["id2label"]
with Image.open(io.BytesIO(sys.stdin.buffer.read())) as source:
    if source.format != "JPEG" or max(source.size) > 2048:
        raise ValueError("Expected a resized JPEG")
    image = ImageOps.exif_transpose(source).convert("RGB")
    size = processor["size"]
    image = image.resize((size["width"], size["height"]), Image.Resampling.BICUBIC)
pixels = np.asarray(image, dtype=np.float32) * processor["rescale_factor"]
pixels = (pixels - np.array(processor["image_mean"], dtype=np.float32)) / np.array(processor["image_std"], dtype=np.float32)
inputs = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
options = ort.SessionOptions()
options.intra_op_num_threads = 1
options.enable_cpu_mem_arena = False
options.enable_mem_pattern = False
options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
options.add_session_config_entry("session.disable_prepacking", "1")
session = ort.InferenceSession(str(model_dir / "model_int8.onnx"), options, providers=["CPUExecutionProvider"])
logits = session.run(None, {session.get_inputs()[0].name: inputs})[0][0]
index = int(np.argmax(logits))
weights = np.exp(logits - np.max(logits))
print(json.dumps({"label": labels[str(index)].replace("_", " ").capitalize(), "score": float(weights[index] / weights.sum())}))

