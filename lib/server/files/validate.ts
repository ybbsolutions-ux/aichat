import { fileTypeFromBuffer } from "file-type";

const MAX = Number(process.env.MAX_FILE_SIZE_BYTES || 10485760);
const DENY = new Set(["exe","bat","cmd","sh","js","php","zip","rar","7z"]);

const ALLOWED: Record<string, string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  txt: ["text/plain"],
  md: ["text/markdown"],
  csv: ["text/csv", "application/csv", "text/plain"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
};

export function getExt(filename: string) {
  const m = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m?.[1] || "";
}

export function assertSize(size: number) {
  if (size > MAX) throw new Error("FILE_TOO_LARGE");
}

export async function sniffMime(buf: Buffer) {
  const ft = await fileTypeFromBuffer(buf);
  return ft?.mime || null;
}

export function assertAllowed(filename: string, sniffed: string | null, browserMime: string | null) {
  const ext = getExt(filename);
  if (!ext || DENY.has(ext)) throw new Error("FILE_TYPE_NOT_ALLOWED");

  const allowedMimes = ALLOWED[ext];
  if (!allowedMimes) throw new Error("FILE_TYPE_NOT_ALLOWED");

  if (["pdf","png","jpg","jpeg"].includes(ext)) {
    if (!sniffed || !allowedMimes.includes(sniffed)) throw new Error("FILE_TYPE_NOT_ALLOWED");
    return sniffed;
  }

  if (ext === "docx" || ext === "xlsx") {
    if (!browserMime || !allowedMimes.includes(browserMime)) throw new Error("FILE_TYPE_NOT_ALLOWED");
    if (sniffed && sniffed !== "application/zip") throw new Error("FILE_TYPE_NOT_ALLOWED");
    return browserMime;
  }

  if (browserMime && (allowedMimes.includes(browserMime) || browserMime.startsWith("text/"))) return browserMime;

  throw new Error("FILE_TYPE_NOT_ALLOWED");
}
