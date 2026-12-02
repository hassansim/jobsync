"use client";

import { directInvokeParts } from "@/models/agent.model";
import type { DirectInvokeToolName } from "@/lib/agent/registry";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgentChat } from "@/components/agent/AgentChatProvider";

// Same pattern as AgentResumePicker: sends the job's label, never its id; the
// tool resolves the label against the caller's own jobs.
export function AgentJobPicker({
  prompt,
  jobs,
  toolName,
  messageFor,
}: {
  prompt: string;
  jobs: { id: string; label: string }[];
  toolName: DirectInvokeToolName;
  messageFor: (label: string) => string;
}) {
  const { sendMessage } = useAgentChat();

  const pick = (id: string) => {
    const label = jobs.find((j) => j.id === id)?.label;
    if (!label) return;
    void sendMessage({
      parts: directInvokeParts(messageFor(label), toolName, undefined, label),
    });
  };

  return (
    <div className="text-sm">
      <p>{prompt}</p>
      <Select onValueChange={pick}>
        <SelectTrigger aria-label="Select a job" className="mt-2 w-full">
          <SelectValue placeholder="Pick a job" />
        </SelectTrigger>
        <SelectContent>
          {jobs.map((job) => (
            <SelectItem key={job.id} value={job.id}>
              {job.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
