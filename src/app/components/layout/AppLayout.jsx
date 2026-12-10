"use client";

import { usePathname } from "next/navigation";

import Navbar from "./Navbar";
import BottomBar from "./BottomBar";
import ReminderScheduler from "./ReminderScheduler";
import OfflineSync from "./OfflineSync";
import AppShortcuts from "./AppShortcuts";
import OfflineReady from "./OfflineReady";
import ScrollMemory, { ScrollSaver } from "./ScrollMemory";

export default function AppLayout({ children }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-app text-ink">
      <Navbar />
      {/* Keyed by page: records the scroll spot of the page being left. */}
      <ScrollSaver key={pathname} path={pathname} />

      {/* New delivery hides the bottom bar (BottomBar), so it needs less room below. */}
      <main
        className={
          pathname === "/deliveries/new"
            ? "px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-3"
            : "px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-3"
        }
      >
        <OfflineSync />
        {children}
      </main>

      <BottomBar />
      <ReminderScheduler />
      <AppShortcuts />
      <OfflineReady />
      <ScrollMemory />
    </div>
  );
}
