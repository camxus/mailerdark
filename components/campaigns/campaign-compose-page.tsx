"use client";

import { FormSkeleton } from "@/components/ui/skeleton";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  useCampaign, useUpdateCampaign, usePreviewCampaign, type Campaign,
} from "@/lib/queries/campaigns";
import dynamic from "next/dynamic";

const SplitEditorPane = dynamic(
  () => import("@/components/campaigns/editor/split-editor-pane").then((m) => m.SplitEditorPane),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[500px] sm:h-[620px] items-center justify-center rounded-lg border border-line bg-canvas text-sm text-ink-soft">
        Loading editor…
      </div>
    ),
  }
);

export function CampaignComposePage({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const router = useRouter();
  const { data: campaign, isLoading } = useCampaign(workspaceId, campaignId);

  if (isLoading || !campaign) {
    return <FormSkeleton fields={2} />;
  }

  return (
    <CampaignComposeForm
      workspaceId={workspaceId}
      campaignId={campaignId}
      campaign={campaign}
      router={router}
    />
  );
}

function CampaignComposeForm({
  workspaceId,
  campaignId,
  campaign,
  router,
}: {
  workspaceId: string;
  campaignId: string;
  campaign: Campaign;
  router: ReturnType<typeof useRouter>;
}) {
  const updateCampaign = useUpdateCampaign(workspaceId, campaignId);
  const previewCampaign = usePreviewCampaign(workspaceId, campaignId);
  const { mutateAsync: saveContent } = updateCampaign;
  const { mutateAsync: renderPreview } = previewCampaign;
  const [htmlContent, setHtmlContent] = useState(campaign.htmlContent);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const isLive = campaign.status !== "DRAFT";

  const latest = useRef(htmlContent);
  const lastSaved = useRef(campaign.htmlContent);
  useEffect(() => {
    latest.current = htmlContent;
  });

  // Debounced save, only when the content really changed. (Depending on the
  // mutation objects re-ran this every render and saved in a loop.)
  useEffect(() => {
    if (isLive || htmlContent === lastSaved.current) return;
    const timer = setTimeout(async () => {
      const content = latest.current;
      await saveContent({ htmlContent: content });
      lastSaved.current = content;
      const result = await renderPreview({}).catch(() => null);
      if (result) setPreviewHtml(result.html);
    }, 1500);
    return () => clearTimeout(timer);
  }, [htmlContent, isLive, saveContent, renderPreview]);

  // Leaving the page within the debounce window must not drop the last edits.
  useEffect(() => {
    return () => {
      if (!isLive && latest.current !== lastSaved.current) {
        void saveContent({ htmlContent: latest.current });
      }
    };
  }, [isLive, saveContent]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            onClick={() => router.push(`/w/${workspaceId}/campaigns/${campaign.id}/edit`)}
            className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"
          >
            <ArrowLeft size={15} /> Back to details
          </button>
          <CampaignBadge status={campaign.status} />
        </div>
      </div>

      <SplitEditorPane
        workspaceId={workspaceId}
        value={htmlContent}
        onChange={setHtmlContent}
        previewHtml={previewHtml}
        disabled={isLive}
      />
    </div>
  );
}

const statusTone = {
  DRAFT: "neutral" as const, SCHEDULED: "amber" as const, SENDING: "teal" as const,
  SENT: "green" as const, FAILED: "red" as const, PAUSED: "amber" as const,
};
function CampaignBadge({ status }: { status: Campaign["status"] }) {
  return <Badge tone={statusTone[status]}>{status.toLowerCase()}</Badge>;
}
