# Built from the repository root: docker build -f services/cutout/Dockerfile .
FROM node:22-bookworm-slim

# Without the malloc settings the process runs out of memory on the second photo.
# onnxruntime would send usage data to Microsoft.
ENV NODE_ENV=production \
    ORT_DISABLE_TELEMETRY=1 \
    MALLOC_ARENA_MAX=2 \
    MALLOC_TRIM_THRESHOLD_=100000

WORKDIR /app/services/cutout
COPY services/cutout/package.json services/cutout/package-lock.json ./
# "skip": the package has the CPU files, the download would add the GPU ones.
RUN ONNXRUNTIME_NODE_INSTALL=skip npm ci --omit=dev --no-audit --no-fund \
  && npm cache clean --force

# BEN3, MIT and DINOv3 licences. Before the code, so a code change keeps this
# layer. MODEL_URL can point to the backup copy; the checksum stays.
ARG MODEL_URL=https://huggingface.co/PramaLLC/BEN3/resolve/65375e59851e9ce58ca5033bfa44f4ff75aa00d5/ben3.onnx
ARG MODEL_SHA256=a8aee342cb7742e95cf1a3251201608e0978701c6ddc39598ca1b6fce7ccd4f3
RUN mkdir /app/model \
  && node -e "const { createWriteStream } = require('node:fs'); const { pipeline } = require('node:stream/promises'); fetch(process.env.MODEL_URL).then((r) => { if (!r.ok) throw new Error('model download answered ' + r.status); return pipeline(r.body, createWriteStream('/app/model/ben3.onnx')); })" \
  && echo "$MODEL_SHA256  /app/model/ben3.onnx" | sha256sum -c

# The same relative paths as in the repository.
COPY services/cutout/*.ts ./
COPY src/lib/photoFormat.ts /app/src/lib/photoFormat.ts

USER node
CMD ["node", "server.ts"]
