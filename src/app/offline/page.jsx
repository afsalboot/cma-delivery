"use client";

import { HomeIcon, RefreshCwIcon, WifiOffIcon } from "@/app/components/ui/icons";

import { Button, Card, EmptyState, Page } from "../components/ui/kit";

// Shown by the service worker for a screen that isn't saved on the phone yet.
export default function OfflinePage() {
  return (
    <Page>
      <Card>
        <EmptyState
          icon={WifiOffIcon}
          title="No internet"
          text="This screen isn't saved on your phone yet. Open it once with internet and it will work offline next time."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon={HomeIcon} onClick={() => window.location.assign("/")}>
                Home
              </Button>
              <Button variant="secondary" icon={RefreshCwIcon} onClick={() => window.location.reload()}>
                Try again
              </Button>
            </div>
          }
        />
      </Card>
    </Page>
  );
}
