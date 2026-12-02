const { count, findMany } = vi.hoisted(() => ({ count: vi.fn(), findMany: vi.fn() }));

vi.mock("@/lib/db", () => ({ default: { job: { count, findMany } } }));
vi.mock("@/lib/jobs/canonicalize", () => ({ entityLabelValue: (s: string) => s.toLowerCase() }));
vi.mock("@/lib/telemetry", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { buildListJobsTool } from "@/lib/agent/tools/listJobs";

const run = (tool: ReturnType<typeof buildListJobsTool>, input: Record<string, unknown>) =>
  (tool.execute as (i: unknown, o: unknown) => Promise<any>)(input, { toolCallId: "t", messages: [] });

const row = {
  id: "j1",
  createdAt: new Date("2026-12-01T10:00:00Z"),
  appliedDate: new Date("2026-12-02T10:00:00Z"),
  dueDate: null,
  salaryRange: "100k",
  matchScore: 85,
  jobType: "FT",
  Status: { label: "Applied", value: "applied" },
  JobTitle: { label: "IT Officer" },
  Company: { label: "Seaside Bank" },
  Location: null,
};

describe("list_jobs agent tool", () => {
  beforeEach(() => {
    count.mockReset().mockResolvedValue(1);
    findMany.mockReset().mockResolvedValue([row]);
  });

  it("scopes to the session user, ignoring any userId the model sends", async () => {
    await run(buildListJobsTool("user-a"), { userId: "user-b" });
    expect(findMany.mock.lastCall?.[0].where.userId).toBe("user-a");
    expect(count.mock.lastCall?.[0].where.userId).toBe("user-a");
  });

  it("applies filters, match sorting and the limit cap", async () => {
    await run(buildListJobsTool("u"), { status: "applied", company: "Seaside", sortBy: "match", limit: 999 });
    const args = findMany.mock.lastCall?.[0];
    expect(args.where).toMatchObject({ Status: { value: "applied" }, Company: { value: "seaside" } });
    expect(args.orderBy[0]).toEqual({ matchScore: { sort: "desc", nulls: "last" } });
    expect(args.take).toBe(40);
  });

  it("returns a compact job summary", async () => {
    const out = await run(buildListJobsTool("u"), {});
    expect(out).toEqual({
      status: "ok",
      total: 1,
      shown: 1,
      jobs: [{
        id: "j1", title: "IT Officer", company: "Seaside Bank", location: null, status: "Applied",
        matchScore: 85, salaryRange: "100k", jobType: "FT", added: "2026-12-01", applied: "2026-12-02", due: null,
      }],
    });
  });

  it("reports a failure instead of throwing", async () => {
    findMany.mockRejectedValue(new Error("db down"));
    expect(await run(buildListJobsTool("u"), {})).toEqual({ status: "error", reason: expect.any(String) });
  });
});
