"use client";

import type { AgentListJobsResult } from "@/models/agent.model";

// A one-line receipt: the assistant's reply carries the answer itself
export function ListJobsResult({ output }: { output: AgentListJobsResult }) {
  if (output.status === "error") {
    return <p className="text-sm">Couldn&apos;t read your jobs — {output.reason}</p>;
  }
  return (
    <p className="text-sm">
      Read <strong>{output.shown}</strong> of your {output.total} saved{" "}
      {output.total === 1 ? "job" : "jobs"}.
    </p>
  );
}
