"use client";

import { usePathname } from "next/navigation";

import Navbar from "./Navbar";
import BottomBar, { hidesBottomBar } from "./BottomBar";
import SideNav from "./SideNav";
import ReminderScheduler from "./ReminderScheduler";
import OfflineSync from "./OfflineSync";
import AppShortcuts from "./AppShortcuts";
import HomeWidgetSync from "./HomeWidgetSync";
import OfflineReady from "./OfflineReady";
import PaymentWatcher from "./PaymentWatcher";
import ShopLoader from "./ShopLoader";
import ScrollMemory, { ScrollSaver } from "./ScrollMemory";

export default function AppLayout({ children }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-app text-ink">
      {/* Phone: top bar + bottom bar. Desktop (lg): sidebar only. */}
      <Navbar />
      <SideNav />
      {/* Keyed by page: records the scroll spot of the page being left. */}
      <ScrollSaver key={pathname} path={pathname} />

      {/* Pages that hide the bottom bar (New delivery, Settings, hotels) need less room below. */}
      <main
        className={
          hidesBottomBar(pathname)
            ? "px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-3 lg:pl-72 lg:pr-8 lg:pt-8"
            : "px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-3 lg:pb-10 lg:pl-72 lg:pr-8 lg:pt-8"
        }
      >
        <OfflineSync />
        {children}
      </main>

      <BottomBar />
      <ReminderScheduler />
      <AppShortcuts />
      <HomeWidgetSync />
      <OfflineReady />
      <PaymentWatcher />
      <ShopLoader />
      <ScrollMemory />
    </div>
  );
}
