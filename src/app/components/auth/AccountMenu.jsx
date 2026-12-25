"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRightIcon, LogOutIcon, SettingsIcon, UserIcon } from "@/app/components/ui/icons";

import { useAuth } from "@/context/AuthContext";
import { displayName, useProfile } from "@/service/profileApi";

import ConfirmDialog from "../ui/ConfirmDialog";
import { cn } from "../ui/kit";

// Profile menu: who's logged in, the way into Settings, and log out.
// Every setting itself lives on the Settings page (src/app/settings/page.jsx).
export default function AccountMenu({ up = false }) {
  const { user, biometric, logout } = useAuth();
  const { data: profile } = useProfile();
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const close = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);

    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="grid size-10 place-items-center rounded-xl border border-white/10 bg-chrome-2 text-on-chrome-muted transition hover:text-on-chrome"
      >
        <UserIcon size={18} />
      </button>

      {open && (
        <div
          role="menu"
          className={cn("animate-menu absolute z-50 w-72 overflow-hidden rounded-2xl border border-line-strong bg-surface p-1.5 opacity-100 shadow-pop isolate", up ? "bottom-12 left-0" : "right-0 top-12")}
          style={{ backgroundColor: "var(--surface)" }}
        >
          <Link
            href="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-surface-2"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-bold uppercase text-brand-text">
              {displayName(profile, user).charAt(0)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-ink">{displayName(profile, user)}</span>
              <span className="block text-xs text-subtle">View profile</span>
            </span>
            <ChevronRightIcon size={16} className="text-subtle" />
          </Link>

          <Link
            href="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] text-ink transition hover:bg-surface-2"
          >
            <SettingsIcon size={17} className="shrink-0 text-muted" />
            <span className="flex-1">Settings</span>
            <ChevronRightIcon size={16} className="text-subtle" />
          </Link>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setConfirmLogout(true);
            }}
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] text-danger transition hover:bg-danger-soft"
          >
            <LogOutIcon size={17} className="shrink-0" />
            Log out
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmLogout}
        tone="warning"
        title="Log out?"
        description={
          biometric.enabled
            ? "You can log back in with your fingerprint. To stop that, turn off fingerprint login first."
            : "You'll need your email and password to log in again."
        }
        confirmLabel="Log out"
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
      />
    </div>
  );
}
