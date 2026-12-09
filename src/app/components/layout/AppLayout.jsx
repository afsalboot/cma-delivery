"use client";

import Navbar from "./Navbar";
import BottomBar from "./BottomBar";
import ReminderScheduler from "./ReminderScheduler";
import ScrollMemory from "./ScrollMemory";

export default function AppLayout({ children }) {
  return (
    <div className="min-h-screen bg-app text-ink">
      <Navbar />

      <main className="px-4 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] pt-3">
        {children}
      </main>

      <BottomBar />
      <ReminderScheduler />
      <ScrollMemory />
    </div>
  );
}
