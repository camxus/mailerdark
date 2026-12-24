"use client";

import { FormSkeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { Key, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FadeIn } from "@/components/ui/motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/input";
import { useSendingSettings, useUpdateSendingSettings } from "@/lib/queries/settings";

export function SendingSettingsPage({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const { data: settings, isLoading } = useSendingSettings(workspaceId);
  const updateSettings = useUpdateSendingSettings(workspaceId);

  const [apiKey, setApiKey] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await updateSettings.mutateAsync({ resendApiKey: apiKey });
    setApiKey("");
  }

  if (isLoading) {
    return <FormSkeleton fields={1} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Sending settings</h1>
        <p className="mt-1 text-sm text-ink-soft">Configure your email sending provider.</p>
      </div>

      {settings?.providers && <ProviderOrderCard providers={settings.providers} />}

      <Card className="p-4 sm:p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="rounded-md bg-surface p-2 text-ink-soft">
            <Key size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink">Resend API key</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              Use a workspace-specific Resend API key for sending emails. If not set, the server will fall back to the global RESEND_API_KEY.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="resendApiKey">API key</Label>
            <Input
              id="resendApiKey"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={settings?.resendApiKeySet ? "Enter a new key to replace" : "re_..."}
              className="mt-1.5"
            />
            {settings?.resendApiKeySet && (
              <p className="mt-1 text-xs text-ink-soft">
                Key saved ({settings.resendApiKeyMasked}) — enter a new one to replace it.
              </p>
            )}
          </div>

          <FieldError>{updateSettings.error?.message}</FieldError>

          <div className="flex justify-end">
            <Button type="submit" loading={updateSettings.isPending}>
              {updateSettings.isPending ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function ProviderOrderCard({ providers }: { providers: NonNullable<ReturnType<typeof useSendingSettings>["data"]>["providers"] }) {
  const names = { resend: "Resend", ses: "AWS SES" } as const;
  const modeText =
    providers.mode === "ses"
      ? "Mail is sent only through AWS SES (EMAIL_PROVIDER=ses)."
      : providers.mode === "resend"
        ? "Mail is sent only through Resend (EMAIL_PROVIDER=resend)."
        : "Mail goes through Resend first. If Resend can't send (daily quota used up, rate limited, or an error), it automatically falls back to AWS SES.";

  return (
    <FadeIn>
      <Card className="p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-ink">Sending order</h2>
        <p className="mt-0.5 text-sm text-ink-soft">{modeText}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {providers.order.length === 0 && (
            <Badge tone="red">No provider configured</Badge>
          )}
          {providers.order.map((name, i) => (
            <div key={name} className="flex items-center gap-2">
              {i > 0 && <ArrowRight size={14} className="text-ink-soft" />}
              <Badge tone={i === 0 ? "teal" : "neutral"}>
                {i === 0 ? "1st" : "Fallback"}: {names[name]}
              </Badge>
            </div>
          ))}
        </div>
        {providers.mode === "auto" && !providers.ses.configured && (
          <p className="mt-3 text-xs text-ink-soft">
            AWS SES fallback is off. Set SES_REGION, SES_ACCESS_KEY_ID and SES_SECRET_ACCESS_KEY to enable it.
          </p>
        )}
        {providers.mode === "auto" && !providers.resend.configured && (
          <p className="mt-3 text-xs text-ink-soft">
            No Resend key found, so mail is going straight to AWS SES. Add a key below or set RESEND_API_KEY.
          </p>
        )}
      </Card>
    </FadeIn>
  );
}
