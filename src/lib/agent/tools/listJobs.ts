import { tool } from "ai";
import { AGENT_TOOL_DESCRIPTIONS } from "@/lib/agent/prompt";
import { AgentListJobsSchema } from "@/models/agent.schema";
import { log } from "@/lib/telemetry";
import type { AgentListJobsResult } from "@/models/agent.model";

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 40;

/**
 * Read-only view of the caller's own saved jobs. userId is a closure
 * parameter from the authenticated session; the model's input only filters
 * within that user's rows.
 */
export function buildListJobsTool(userId: string) {
  return tool({
    description: AGENT_TOOL_DESCRIPTIONS.list_jobs,
    inputSchema: AgentListJobsSchema,
    execute: async (raw): Promise<AgentListJobsResult> => {
      try {
        // Loaded on use so importing the tool set stays free of the DB client
        const [{ default: prisma }, { entityLabelValue }] = await Promise.all([
          import("@/lib/db"),
          import("@/lib/jobs/canonicalize"),
        ]);
        const limit = Math.min(raw?.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
        const where = {
          userId,
          ...(raw?.status && { Status: { value: raw.status } }),
          ...(raw?.company && {
            Company: { value: entityLabelValue(raw.company, { stripLegalSuffix: true }) },
          }),
        };
        const orderBy =
          raw?.sortBy === "match"
            ? [{ matchScore: { sort: "desc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }]
            : [{ createdAt: "desc" as const }];

        const [total, rows] = await Promise.all([
          prisma.job.count({ where }),
          prisma.job.findMany({
            where,
            select: {
              id: true,
              createdAt: true,
              appliedDate: true,
              dueDate: true,
              salaryRange: true,
              matchScore: true,
              jobType: true,
              Status: { select: { label: true, value: true } },
              JobTitle: { select: { label: true } },
              Company: { select: { label: true } },
              Location: { select: { label: true } },
            },
            orderBy,
            take: limit,
          }),
        ]);

        return {
          status: "ok",
          total,
          shown: rows.length,
          jobs: rows.map((r) => ({
            id: r.id,
            title: r.JobTitle.label,
            company: r.Company.label,
            location: r.Location?.label ?? null,
            status: r.Status.label ?? r.Status.value,
            matchScore: r.matchScore ?? null,
            salaryRange: r.salaryRange ?? null,
            jobType: r.jobType ?? null,
            added: r.createdAt.toISOString().slice(0, 10),
            applied: r.appliedDate ? r.appliedDate.toISOString().slice(0, 10) : null,
            due: r.dueDate ? r.dueDate.toISOString().slice(0, 10) : null,
          })),
        };
      } catch (error) {
        log.error("[agent-chat] list_jobs failed", { error: String(error) });
        return { status: "error", reason: "Reading your jobs failed. Try again." };
      }
    },
  });
}
