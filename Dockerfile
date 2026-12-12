FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ca-certificates curl libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN python3 -m venv .venv && .venv/bin/pip install --no-cache-dir onnxruntime==1.32.0 Pillow==11.3.0 numpy==2.2.6
ARG MODEL=https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX/resolve/e5e50bfc6425aa546f3b4421ca8bd79d0dd610b8
RUN mkdir model && cd model && for file in config.json preprocessor_config.json onnx/model_int8.onnx; do curl --fail --location --retry 3 "$MODEL/$file" -O || exit 1; done
COPY assets/ ./assets/
COPY app.js index.html style.css stickers.html server.mjs recognition.mjs food-groups.mjs classify.py ./
RUN mkdir -p data && chown node:node data
USER node
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
RUN .venv/bin/python classify.py < assets/food.jpg
ENV PORT=7860 HOST=0.0.0.0
EXPOSE 7860
CMD ["node","server.mjs"]
