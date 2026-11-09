import { installMSEIntercept } from "./hevc/index.js";
import { playHevcInMse } from "./hevc-player.mjs";

installMSEIntercept({
  workerUrl: "/static/hevc/transcode-worker.js",
  wasmUrl: "/static/hevc/wasm/hevc-decode.js",
  wasmBinaryUrl: "/static/hevc/wasm/hevc-decode.wasm",
  poolSize: 2,
  logLevel: "warn",
});

window.playHevcInMse = playHevcInMse;
