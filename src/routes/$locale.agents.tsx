import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AgentsPreview } from "@/showroom/agents/agents-preview";
import { showroomHead } from "@/showroom/seo";

export const Route = createFileRoute("/$locale/agents")({
  validateSearch: z.object({
    operation: z.string().max(100).optional().catch(undefined),
    conversation: z.uuid().optional().catch(undefined),
    record: z.string().max(100).optional().catch(undefined),
  }),
  head: ({ match }) =>
    showroomHead({
      title: "Agents plugin demo",
      description:
        "Private operation-based chat, saved conversations, file attachments and individual action approvals, with a deterministic mock runtime.",
      path: match.pathname,
    }),
  component: AgentsPreview,
});
