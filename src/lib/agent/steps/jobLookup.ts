import prisma from "@/lib/db";
import type { JobResponse } from "@/models/job.model";

export type JobChoice = { id: string; label: string };

export type JobLookup =
  | { status: "ok"; job: JobResponse }
  | { status: "needs_job"; jobs: JobChoice[] }
  | { status: "no_job" };

const CHOICE_LIMIT = 15;

const labelOf = (j: { JobTitle: { label: string }; Company: { label: string } }) =>
  `${j.JobTitle.label} at ${j.Company.label}`;

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length >= 3);
const STOP = new Set(["the", "and", "for", "job", "role", "one", "at", "with"]);

// Rows sharing the most meaningful words with what the user typed
function bestWordMatches<T extends { JobTitle: { label: string }; Company: { label: string } }>(rows: T[], name: string): T[] {
  const asked = new Set(words(name).filter((w) => !STOP.has(w)));
  if (!asked.size) return [];
  const scored = rows.map((r) => ({ r, n: words(labelOf(r)).filter((w) => asked.has(w)).length }));
  const top = Math.max(...scored.map((x) => x.n));
  return top > 0 ? scored.filter((x) => x.n === top).map((x) => x.r) : [];
}

// The page's job wins. Off a job page, jobName (the user's words, or a label
// a picker sent back) is matched against the caller's OWN jobs only — userId
// is in every where clause, so neither pageContext nor the model can reach
// another user's job. Anything unresolved returns choices instead of guessing.
export async function resolveJobForAgent(
  userId: string,
  pageJobId?: string,
  jobName?: string,
): Promise<JobLookup> {
  if (pageJobId) {
    const job = await prisma.job.findFirst({
      where: { id: pageJobId, userId },
      include: { JobTitle: true, Company: true, Location: true },
    });
    // Prisma's generated shape is structurally what convertJobToText reads but
    // is not nominally job.model's JobResponse — same cast as resumeLookup.
    if (job) return { status: "ok", job: job as unknown as JobResponse };
  }

  const rows = await prisma.job.findMany({
    where: { userId },
    select: { id: true, JobTitle: { select: { label: true } }, Company: { select: { label: true } } },
    orderBy: { createdAt: "desc" },
  });
  if (rows.length === 0) return { status: "no_job" };

  const choices = rows.map((r) => ({ id: r.id, label: labelOf(r) }));
  const name = jobName?.trim().toLowerCase();
  let picked: { id: string } | undefined;
  if (name) {
    const exact = rows.filter((r) => labelOf(r).toLowerCase() === name);
    const candidates = exact.length ? exact : bestWordMatches(rows, name);
    if (candidates.length === 1) picked = candidates[0];
    else if (candidates.length > 1) {
      return { status: "needs_job", jobs: candidates.slice(0, CHOICE_LIMIT).map((r) => ({ id: r.id, label: labelOf(r) })) };
    }
  }
  if (!picked) return { status: "needs_job", jobs: choices.slice(0, CHOICE_LIMIT) };

  const job = await prisma.job.findFirst({
    where: { id: picked.id, userId },
    include: { JobTitle: true, Company: true, Location: true },
  });
  if (!job) return { status: "no_job" };
  return { status: "ok", job: job as unknown as JobResponse };
}
