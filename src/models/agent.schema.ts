import { z } from "zod";
import { APP_CONSTANTS, JOB_STATUS_VALUES } from "@/lib/constants";
import { McpAddJobInputShape, McpAddQuestionInputShape } from "@/models/mcp.schema";

export const AgentChatRequestSchema = z.object({
  // Validated by the SDK downstream, not here. The whole array is
  // client-supplied; nothing in it widens what the request can touch,
  // because userId always comes from the session.
  messages: z.array(z.any()),
  pageContext: z
    .object({
      route: z.string().optional(),
      jobId: z.string().optional(),
      resumeId: z.string().optional(),
    })
    .optional(),
});

export type AgentChatRequest = z.infer<typeof AgentChatRequestSchema>;

// Derived from the MCP RAW shape, not McpAddJobSchema: AI SDK's tool()
// uses one schema for both the JSON schema the model reads and the
// validation of what it returns, so the date transforms are deferred to
// AgentAddJobParseSchema. status keeps its z.preprocess — that is what
// keeps enum: [...] on the input side of the emitted JSON schema.
export const AgentAddJobSchema = z
  .object(McpAddJobInputShape)
  .omit({ upsert: true, allowDuplicate: true })
  .extend({
    jobDescription: z
      .string()
      .refine((val) => val === "N/A" || val.length >= 10, "jobDescription must be at least 10 characters")
      .optional()
      .describe("What the job involves, in the user's own words, copied verbatim and never summarised. Always include this field, even if their description is only one sentence and looks nothing like a full posting, and never condense it into tags instead. If you were shown only the opening portion of a pasted posting, copy the portion you were shown. Use 'N/A' only if the user explicitly declines to give any description after being asked once."),
  });

export const AgentAddJobInputShape = AgentAddJobSchema.shape;

// A paste turn: execute saves the paste, so there is no field to copy into
export const AgentAddJobPasteTurnSchema = AgentAddJobSchema.omit({ jobDescription: true });

// Parsed inside execute, after the model's input has been validated.
export const AgentAddJobParseSchema = AgentAddJobSchema.extend({
  dueDate: z.iso.datetime({ offset: true }).optional().transform((v) => (v ? new Date(v) : undefined)),
  appliedDate: z.iso.datetime({ offset: true }).optional().transform((v) => (v ? new Date(v) : undefined)),
});

export type AgentAddJobInput = z.infer<typeof AgentAddJobParseSchema>;

// One optional field, and never an id: the model names a resume the way the
// user did, and the server resolves it ownership-scoped. An id-shaped input
// would be an IDOR surface the model could be talked into filling.
export const AgentGetResumeSchema = z.object({
  resumeTitle: z.string().optional().describe("The title of the resume to read, as the user referred to it. Omit this entirely if the user did not name one — the app then uses the resume they are currently viewing, or their default resume."),
});

export type AgentGetResumeInput = z.infer<typeof AgentGetResumeSchema>;

// Filters only: the user is fixed by the session, never by the model
export const AgentListJobsSchema = z.object({
  status: z
    .preprocess((v) => (typeof v === "string" ? v.toLowerCase() : v), z.enum(JOB_STATUS_VALUES))
    .optional()
    .describe(`Only jobs with this status. One of: ${JOB_STATUS_VALUES.join(", ")}. Omit for all jobs.`),
  company: z.string().min(1).optional().describe("Only jobs at this company, as the user named it."),
  sortBy: z.enum(["recent", "match"]).optional().describe("\"match\" sorts by AI match score, highest first; default is most recently added."),
  limit: z.number().int().min(1).max(40).optional().describe("How many jobs to return, 1–40. Default 25."),
});

// Same one-optional-field shape as AgentGetResumeSchema, and never an id: the
// model names a resume the way the user did, and the server resolves it
// ownership-scoped.
export const AgentReviewResumeSchema = z.object({
  resumeTitle: z.string().optional().describe("The title of the resume to review, as the user referred to it. Omit this entirely if the user did not name one — the app then uses the resume they are currently viewing, or their default resume."),
});

export type AgentReviewResumeInput = z.infer<typeof AgentReviewResumeSchema>;

// No job field of any kind: match_job scores the job the user is viewing, and
// the id comes from server-held page context. An id-shaped input would be an
// IDOR surface the model could be talked into filling.
export const AgentMatchJobSchema = z.object({
  jobName: z.string().optional().describe("Only when the user is NOT on a job page: the saved job they mean, as they named it, e.g. \"IT Officer at Seaside Bank\". Omit it on a job page, and omit it if they named no job — the app then offers a list to pick from."),
  resumeTitle: z.string().optional().describe("The title of the resume to match against, as the user referred to it. Omit this entirely if the user did not name one — the app then uses the resume linked to the job, or their default resume."),
});

export type AgentMatchJobInput = z.infer<typeof AgentMatchJobSchema>;

// No job field of any kind, for the same reason AgentMatchJobSchema has none:
// the letter is written for the job the user is viewing, and the id comes from
// server-held page context.
export const AgentCoverLetterSchema = z.object({
  jobName: z.string().optional().describe("Only when the user is NOT on a job page: the saved job they mean, as they named it, e.g. \"IT Officer at Seaside Bank\". Omit it on a job page, and omit it if they named no job — the app then offers a list to pick from."),
  resumeTitle: z.string().optional().describe("The title of the resume the letter should draw on, as the user referred to it. Omit this entirely if the user did not name one — the app then uses the resume linked to the job, or their default resume."),
});

export type AgentCoverLetterInput = z.infer<typeof AgentCoverLetterSchema>;

// Item derived from the MCP shape, never restated; userId is a closure param
export const AgentAddQuestionSchema = z.object({
  questions: z
    .array(z.object(McpAddQuestionInputShape))
    .min(1)
    .max(APP_CONSTANTS.MAX_QUESTIONS_PER_CALL)
    .describe("Every question the user asked to save, one item each, in the order given."),
});

export type AgentAddQuestionInput = z.infer<typeof AgentAddQuestionSchema>;
