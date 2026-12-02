import "server-only";
import fs from "fs/promises";
import path from "path";
import { log } from "@/lib/telemetry";

// Optional durable copy of resume uploads in Supabase Storage, for hosts with
// an ephemeral disk (Vercel). The local path stays the canonical File.filePath;
// Storage mirrors it and a missing local copy is restored on read.
// Off unless SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are both set.

function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url, key, bucket: process.env.SUPABASE_RESUME_BUCKET || "resumes" };
}

export function isResumeStorageEnabled(): boolean {
  return config() !== null;
}

function headers(key: string): Record<string, string> {
  // Legacy service_role keys are JWTs and go in Authorization too; the newer
  // sb_secret_ keys are sent as apikey only.
  return key.startsWith("eyJ")
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key };
}

// Basename only: every resume lives flat in resumesDir(), and the name already
// carries a timestamp that keeps it unique.
function objectUrl(base: string, bucket: string, filePath: string): string {
  const name = encodeURIComponent(path.basename(filePath));
  return `${base}/storage/v1/object/${encodeURIComponent(bucket)}/${name}`;
}

function contentTypeFor(filePath: string): string {
  return path.extname(filePath).toLowerCase() === ".pdf"
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}

// Throws so the upload fails loudly rather than saving a file that will vanish
export async function uploadResumeObject(
  filePath: string,
  bytes: Uint8Array,
): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  const res = await fetch(objectUrl(cfg.url, cfg.bucket, filePath), {
    method: "POST",
    headers: {
      ...headers(cfg.key),
      "Content-Type": contentTypeFor(filePath),
      "x-upsert": "true",
    },
    body: Buffer.from(bytes),
  });
  if (!res.ok) {
    throw new Error(
      `Resume storage upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`,
    );
  }
}

// Never throws: callers run it after a commit that must not be undone
export async function deleteResumeObject(filePath: string): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  try {
    const res = await fetch(
      `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}`,
      {
        method: "DELETE",
        headers: { ...headers(cfg.key), "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [path.basename(filePath)] }),
      },
    );
    if (!res.ok) {
      log.warn("[ResumeStorage] Delete failed", {
        "file.path": filePath,
        status: res.status,
      });
    }
  } catch (error) {
    log.warn("[ResumeStorage] Delete failed", {
      "file.path": filePath,
      error: String(error),
    });
  }
}

// Makes sure filePath exists on local disk, pulling it from Storage when this
// instance has never seen it. Returns false if it exists in neither place.
export async function ensureLocalResumeFile(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    // not on this instance's disk
  }
  const cfg = config();
  if (!cfg) return false;
  try {
    const res = await fetch(objectUrl(cfg.url, cfg.bucket, filePath), {
      headers: headers(cfg.key),
    });
    if (!res.ok) {
      log.warn("[ResumeStorage] Restore failed", {
        "file.path": filePath,
        status: res.status,
      });
      return false;
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, bytes);
    return true;
  } catch (error) {
    log.warn("[ResumeStorage] Restore failed", {
      "file.path": filePath,
      error: String(error),
    });
    return false;
  }
}
