/**
 * The cutout service: `POST /cutout` reads one raw photo from Storage, removes
 * its background and saves the result. The contract is in
 * `src/integrations/cutout/client.ts`. It keeps nothing and knows nothing else.
 *
 * The signed addresses give access to the files, so they never reach the logs.
 */
import { createServer, type IncomingMessage } from "node:http";
import ort from "onnxruntime-node";
import sharp from "sharp";
import {
  composePhoto,
  MASK_SIZE,
  Rejected,
  readPhoto,
  toModelInput,
} from "./photo.ts";

const MODEL_FILE = "/app/model/ben3.onnx";
/** For one call to Storage. Cloud Run ends the whole request after 180 s. */
const STORAGE_TIMEOUT_MS = 60_000;
const MAX_BODY_BYTES = 16_384;

sharp.cache(false);

function log(severity: "INFO" | "ERROR", message: string, fields: object = {}) {
  console.log(JSON.stringify({ severity, message, ...fields }));
}

const startedAt = Date.now();
// A failure here ends the process, so Cloud Run keeps the previous revision.
const session = await ort.InferenceSession.create(MODEL_FILE, {
  intraOpNumThreads: 2, // the CPUs of the service, see cloudbuild.yaml
  enableCpuMemArena: false,
  executionMode: "sequential",
});

/** BEN3 answers with three masks and a score for each: the best one. */
async function segment(input: Float32Array): Promise<Float32Array> {
  const tensor = new ort.Tensor("float32", input, [1, 3, MASK_SIZE, MASK_SIZE]);
  const outputs = await session.run({ [session.inputNames[0]]: tensor });
  try {
    const masks = outputs[session.outputNames[0]].data as Float32Array;
    const scores = outputs.scores.data as Float32Array;
    const best = scores.indexOf(Math.max(...scores));
    const size = MASK_SIZE * MASK_SIZE;
    return masks.slice(best * size, (best + 1) * size);
  } finally {
    tensor.dispose();
    for (const output of Object.values(outputs)) output.dispose();
  }
}

/** Reading or writing a file failed. The message is safe to log. */
class StorageError extends Error {}

async function callStorage(
  step: "download" | "upload",
  url: URL,
  init: RequestInit = {},
): Promise<Buffer> {
  try {
    const response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new StorageError(`${step} answered ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof StorageError) throw error;
    // The error of fetch may carry the address: only its name and code.
    const { name, cause } = error as Error;
    const code = (cause as { code?: string } | undefined)?.code ?? "";
    throw new StorageError(`${step} failed: ${name} ${code}`.trim());
  }
}

type Answer = { status: number; body: object };

async function cutout(source: URL, target: URL): Promise<Answer> {
  const times: Record<string, number> = {};
  const details: Record<string, unknown> = {};
  let stepStarted = Date.now();
  const timed = (step: string) => {
    times[step] = Date.now() - stepStarted;
    stepStarted = Date.now();
  };
  const report = (severity: "INFO" | "ERROR", message: string) =>
    log(severity, message, {
      ...details,
      ms: times,
      // The highest of the whole process so far, not only of this photo.
      peakMemoryMb: Math.round(process.resourceUsage().maxRSS / 1024),
    });

  try {
    const file = await callStorage("download", source);
    details.sourceBytes = file.length;
    timed("download");

    const photo = await readPhoto(file);
    details.width = photo.width;
    details.height = photo.height;
    const input = await toModelInput(photo);
    timed("decode");

    const mask = await segment(input);
    timed("model");

    const jpeg = await composePhoto(photo, mask);
    details.resultBytes = jpeg.length;
    timed("compose");

    await callStorage("upload", target, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: new Uint8Array(jpeg),
    });
    timed("upload");

    report("INFO", "done");
    return { status: 200, body: { status: "done" } };
  } catch (error) {
    if (error instanceof Rejected) {
      report("INFO", `rejected: ${error.reason}`);
      return {
        status: 422,
        body: { status: "rejected", reason: error.reason },
      };
    }
    if (error instanceof StorageError) {
      report("ERROR", error.message);
      return { status: 502, body: { message: error.message } };
    }
    report("ERROR", `failed: ${String(error)}`);
    return { status: 500, body: { message: "Internal error" } };
  }
}

/** One photo at a time: two would not fit in the memory. */
let queue: Promise<unknown> = Promise.resolve();

function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

/** A signed address of Storage and nothing else. */
function storageUrl(value: unknown): URL | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  const allowed =
    url.protocol === "https:" &&
    url.hostname === "storage.googleapis.com" &&
    !url.port &&
    !url.username &&
    !url.password;
  return allowed ? url : null;
}

async function readAddresses(
  request: IncomingMessage,
): Promise<{ source: URL; target: URL } | null> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (bytes > MAX_BODY_BYTES) return null;
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const source = storageUrl(body?.source);
    const target = storageUrl(body?.target);
    return source && target ? { source, target } : null;
  } catch {
    return null;
  }
}

async function answer(request: IncomingMessage): Promise<Answer> {
  if (request.method !== "POST" || request.url !== "/cutout")
    return { status: 404, body: { message: "Not found" } };
  const addresses = await readAddresses(request);
  if (!addresses) return { status: 400, body: { message: "Invalid request" } };
  return oneAtATime(() => cutout(addresses.source, addresses.target));
}

const server = createServer((request, response) => {
  answer(request)
    .catch((error): Answer => {
      // Only a broken request body gets here.
      log("ERROR", `request failed: ${String(error)}`);
      return { status: 500, body: { message: "Internal error" } };
    })
    .then(({ status, body }) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    });
});

// Listening only now: no photo reaches a server that cannot process it.
server.listen(Number(process.env.PORT ?? 8080), () => {
  log("INFO", "listening", { loadMs: Date.now() - startedAt });
});
