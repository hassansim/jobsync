import { resolveJobForAgent } from "@/lib/agent/steps/jobLookup";
import prisma from "@/lib/db";

vi.mock("@/lib/db", () => ({
  default: { job: { findFirst: vi.fn(), findMany: vi.fn() } },
}));

const db = prisma as unknown as {
  job: { findFirst: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
};

const job = {
  id: "job-1",
  description: "<p>Build things</p>",
  resumeId: "r9",
  workplaceType: "remote",
  JobTitle: { label: "Senior Backend Engineer" },
  Company: { label: "Northwind Cloud" },
  Location: { label: "Toronto" },
};

const rows = [
  { id: "job-1", JobTitle: { label: "Senior Backend Engineer" }, Company: { label: "Northwind Cloud" } },
  { id: "job-2", JobTitle: { label: "IT Officer" }, Company: { label: "Seaside Bank" } },
];

describe("resolveJobForAgent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.job.findFirst.mockResolvedValue(job);
    db.job.findMany.mockResolvedValue(rows);
  });

  it("returns no_job when the caller has no saved jobs", async () => {
    db.job.findMany.mockResolvedValue([]);
    const result = await resolveJobForAgent("user-1", undefined);
    expect(result).toEqual({ status: "no_job" });
    expect(db.job.findFirst).not.toHaveBeenCalled();
  });

  it("offers the caller's own jobs to pick from off a job page", async () => {
    const result = await resolveJobForAgent("user-1", undefined);
    expect(result).toEqual({
      status: "needs_job",
      jobs: [
        { id: "job-1", label: "Senior Backend Engineer at Northwind Cloud" },
        { id: "job-2", label: "IT Officer at Seaside Bank" },
      ],
    });
    expect(db.job.findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
    expect(db.job.findFirst).not.toHaveBeenCalled();
  });

  it("resolves a named job within the caller's jobs only", async () => {
    const result = await resolveJobForAgent("user-1", undefined, "it officer at seaside bank");
    expect(result.status).toBe("ok");
    expect(db.job.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "job-2", userId: "user-1" } }),
    );
  });

  it("matches a partial name when it is unambiguous", async () => {
    await resolveJobForAgent("user-1", undefined, "the Northwind one");
    expect(db.job.findFirst.mock.calls[0][0].where).toEqual({ id: "job-1", userId: "user-1" });
  });

  // pageContext is client-supplied, so the userId in the where clause is the
  // only thing standing between the caller and someone else's job.
  it("scopes the lookup to the caller", async () => {
    await resolveJobForAgent("user-1", "job-1");
    expect(db.job.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "job-1", userId: "user-1" } }),
    );
  });

  it("includes the relations convertJobToText reads", async () => {
    await resolveJobForAgent("user-1", "job-1");
    const args = db.job.findFirst.mock.calls[0][0];
    expect(args.include).toEqual({
      JobTitle: true,
      Company: true,
      Location: true,
    });
  });

  it("returns the job when it belongs to the caller", async () => {
    const result = await resolveJobForAgent("user-1", "job-1");
    expect(result.status).toBe("ok");
    if (result.status === "ok") expect(result.job.id).toBe("job-1");
  });

  it("never returns another user's job for a foreign page id", async () => {
    db.job.findFirst.mockResolvedValue(null);
    const result = await resolveJobForAgent("user-1", "someone-elses-job");
    expect(result.status).toBe("needs_job");
    expect(db.job.findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
  });
});
