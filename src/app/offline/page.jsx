"use client";

import { FiHome, FiRefreshCw, FiWifiOff } from "react-icons/fi";

import { Button, Card, EmptyState, Page } from "../components/ui/kit";

// Shown by the service worker for a screen that isn't saved on the phone yet.
export default function OfflinePage() {
  return (
    <Page>
      <Card>
        <EmptyState
          icon={FiWifiOff}
          title="No internet"
          text="This screen isn't saved on your phone yet. Open it once with internet and it will work offline next time."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon={FiHome} onClick={() => window.location.assign("/")}>
                Home
              </Button>
              <Button variant="secondary" icon={FiRefreshCw} onClick={() => window.location.reload()}>
                Try again
              </Button>
            </div>
          }
        />
      </Card>
    </Page>
  );
}
