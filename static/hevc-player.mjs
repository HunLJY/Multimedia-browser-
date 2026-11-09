import { createFile } from "./hevc/mp4box.all.mjs";

function nextUpdate(buffer) {
  return new Promise((resolve, reject) => {
    let timer = 0;
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("SourceBuffer 追加失败或超时")); };
    const cleanup = () => {
      clearTimeout(timer);
      buffer.removeEventListener("updateend", done);
      buffer.removeEventListener("error", fail);
    };
    buffer.addEventListener("updateend", done, { once: true });
    buffer.addEventListener("error", fail, { once: true });
    // A missing updateend used to leave the player on a forever spinner.
    timer = setTimeout(fail, 3000);
  });
}

export async function codecsFromMp4(arrayBuffer) {
  const file = createFile();
  const info = await new Promise((resolve, reject) => {
    file.onReady = resolve;
    file.onError = reject;
    const buffer = arrayBuffer.slice(0);
    buffer.fileStart = 0;
    file.appendBuffer(buffer);
    file.flush();
    setTimeout(() => reject(new Error("MP4 解析超时")), 3000);
  });
  const video = info.videoTracks?.[0]?.codec || "";
  const audio = info.audioTracks?.[0]?.codec || "";
  return [video, audio].filter(Boolean).join(",");
}


function splitFmp4(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const boxes = [];
  let offset = 0;
  while (offset + 8 <= bytes.length) {
    let size = view.getUint32(offset, false);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    let header = 8;
    if (size === 1) {
      if (offset + 16 > bytes.length) break;
      const hi = view.getUint32(offset + 8, false);
      const lo = view.getUint32(offset + 12, false);
      size = hi * 4294967296 + lo;
      header = 16;
    } else if (size === 0) {
      size = bytes.length - offset;
    }
    if (size < header || offset + size > bytes.length) break;
    boxes.push({ type, start: offset, end: offset + size });
    offset += size;
  }
  const firstMoof = boxes.findIndex((box) => box.type === "moof");
  if (firstMoof <= 0) throw new Error("fMP4 中找不到 moof 分段");
  const initEnd = boxes[firstMoof].start;
  const init = bytes.slice(0, initEnd);
  const segments = [];
  for (let i = firstMoof; i < boxes.length; i += 1) {
    if (boxes[i].type !== "moof") continue;
    let endIndex = i;
    while (endIndex + 1 < boxes.length && boxes[endIndex + 1].type !== "moof") endIndex += 1;
    segments.push(bytes.slice(boxes[i].start, boxes[endIndex].end));
  }
  return { init, segments };
}

export async function playHevcInMse(item, video) {
  const response = await fetch(`/api/hevcstream?path=${encodeURIComponent(item.path)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HEVC 转封装失败：${response.status}`);
  const data = await response.arrayBuffer();
  const codecs = await codecsFromMp4(data);
  if (!codecs.includes("hvc1") && !codecs.includes("hev1")) {
    throw new Error("未识别到 HEVC 视频轨道");
  }
  const mediaSource = new MediaSource();
  const objectUrl = URL.createObjectURL(mediaSource);
  video.src = objectUrl;
  video.load();
  await new Promise((resolve) => {
    if (mediaSource.readyState === "open") return resolve();
    mediaSource.addEventListener("sourceopen", resolve, { once: true });
  });
  const sourceBuffer = mediaSource.addSourceBuffer(`video/mp4; codecs="${codecs}"`);
  try { sourceBuffer.mode = "segments"; } catch { /* proxy may not implement it */ }
  const { init, segments } = splitFmp4(data);
  sourceBuffer.appendBuffer(init);
  await nextUpdate(sourceBuffer);
  for (const segment of segments) {
    sourceBuffer.appendBuffer(segment);
    await nextUpdate(sourceBuffer);
  }
  if (mediaSource.readyState === "open") mediaSource.endOfStream();
  return () => {
    try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
    if (mediaSource.readyState === "open") {
      try { mediaSource.endOfStream(); } catch { /* ignore */ }
    }
  };
}
