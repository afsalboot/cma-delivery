"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiLogOut, FiUser } from "react-icons/fi";
import { MdFingerprint } from "react-icons/md";

import { useAuth } from "@/context/AuthContext";

import ConfirmDialog from "../ui/ConfirmDialog";
import { Spinner } from "../ui/Loader";
import { cn } from "../ui/kit";

function Switch({ checked, disabled, busy, label, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || busy}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50",
        checked ? "bg-brand" : "bg-surface-2 ring-1 ring-line",
      )}
    >
      <span
        className={cn(
          "grid size-5 place-items-center rounded-full bg-white shadow transition",
          checked ? "translate-x-6" : "translate-x-1",
        )}
      >
        {busy && <Spinner className="scale-50 text-brand" />}
      </span>
    </button>
  );
}

// Navbar account menu: who's logged in, the fingerprint login toggle (native
// app only) and log out.
export default function AccountMenu({ up = false }) {
  const { user, biometric, setBiometricEnabled, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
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

  const handleToggle = async (on) => {
    setToggling(true);
    const result = await setBiometricEnabled(on);
    setToggling(false);

    if (result.ok) {
      toast.success(on ? "Fingerprint login is on" : "Fingerprint login is off");
    } else if (result.message) {
      toast.error(result.message);
    }
  };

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
        <FiUser size={18} />
      </button>

      {open && (
        <div
          role="menu"
          className={cn("animate-menu absolute z-50 w-72 overflow-hidden rounded-2xl border border-line-strong bg-surface p-1.5 opacity-100 shadow-pop isolate", up ? "bottom-12 left-0" : "right-0 top-12")}
          style={{ backgroundColor: "var(--surface)" }}
        >
          <div className="px-3 pb-2 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-subtle">
              Logged in as
            </p>
            <p className="mt-0.5 truncate text-[15px] font-semibold text-ink">
              {user?.email || "Unknown user"}
            </p>
          </div>

          {/* Hidden on the web and in APKs built without the plugin. */}
          {biometric.supported && (
            <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
              <MdFingerprint size={20} className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-ink">Fingerprint login</p>
                {!biometric.available && (
                  <p className="text-xs text-subtle">
                    Add a fingerprint in phone settings first
                  </p>
                )}
              </div>
              <Switch
                label="Fingerprint login"
                checked={biometric.enabled}
                disabled={!biometric.available}
                busy={toggling}
                onChange={handleToggle}
              />
            </div>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setConfirmLogout(true);
            }}
            className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] text-danger transition hover:bg-danger-soft"
          >
            <FiLogOut size={17} className="shrink-0" />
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
