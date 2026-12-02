import fs from "fs/promises";
import os from "os";
import path from "path";
import {
  deleteResumeObject,
  ensureLocalResumeFile,
  isResumeStorageEnabled,
  uploadResumeObject,
} from "@/lib/resumeStorage";

vi.mock("server-only", () => ({}));

const ENV = { ...process.env };

describe("resumeStorage", () => {
  let dir: string;
  const fetchMock = vi.fn();

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "resume-storage-"));
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    process.env.SUPABASE_URL = "https://proj.supabase.co/";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_abc";
    delete process.env.SUPABASE_RESUME_BUCKET;
  });

  afterEach(async () => {
    process.env = { ...ENV };
    vi.unstubAllGlobals();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("is a no-op when not configured", async () => {
    delete process.env.SUPABASE_URL;
    expect(isResumeStorageEnabled()).toBe(false);
    await uploadResumeObject(path.join(dir, "a.pdf"), new Uint8Array([1]));
    await deleteResumeObject(path.join(dir, "a.pdf"));
    expect(await ensureLocalResumeFile(path.join(dir, "a.pdf"))).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uploads by basename to the resumes bucket with the secret key", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await uploadResumeObject(path.join(dir, "cv 1.pdf"), new Uint8Array([1, 2]));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://proj.supabase.co/storage/v1/object/resumes/cv%201.pdf");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      apikey: "sb_secret_abc",
      "Content-Type": "application/pdf",
      "x-upsert": "true",
    });
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("throws when the upload is rejected", async () => {
    fetchMock.mockResolvedValue(new Response("bucket not found", { status: 404 }));
    await expect(
      uploadResumeObject(path.join(dir, "a.pdf"), new Uint8Array([1])),
    ).rejects.toThrow(/404/);
  });

  it("restores a missing local file from storage", async () => {
    const target = path.join(dir, "files", "resumes", "b.pdf");
    fetchMock.mockResolvedValue(new Response(new Uint8Array([9, 8]), { status: 200 }));
    expect(await ensureLocalResumeFile(target)).toBe(true);
    expect([...(await fs.readFile(target))]).toEqual([9, 8]);
  });

  it("does not fetch when the file is already local", async () => {
    const target = path.join(dir, "c.pdf");
    await fs.writeFile(target, "x");
    expect(await ensureLocalResumeFile(target)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports false when storage has no copy", async () => {
    fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));
    expect(await ensureLocalResumeFile(path.join(dir, "d.pdf"))).toBe(false);
  });
});
