"use client";

import toast from "react-hot-toast";
import { RotateCcwIcon, Trash2Icon } from "@/app/components/ui/icons";

import { getErrorMessage } from "./errorMessage";

const UNDO_SECONDS = 6;

/**
 * Delete with a few seconds to undo.
 * The item disappears at once (hide); the real delete (commit) runs when the
 * undo time is over, or straight away if the app goes to the background.
 * Undo puts it back (restore) and nothing is deleted.
 *
 * @param {{ label: string, hide: () => (() => void), commit: () => Promise<any>, onDone?: () => void }} options
 *   hide() hides the item and returns restore().
 */
export const deleteWithUndo = ({ label, hide, commit, onDone }) => {
  const restore = hide();
  let settled = false;
  let toastId = null;

  const cleanup = () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onBackground);
    window.removeEventListener("pagehide", run);
    if (toastId) toast.dismiss(toastId);
  };

  async function run() {
    if (settled) return;
    settled = true;
    cleanup();

    try {
      await commit();
      onDone?.();
    } catch (error) {
      console.error(error);
      restore();
      toast.error(getErrorMessage(error, "Couldn't delete, so it was put back. Try again."));
    }
  }

  const undo = () => {
    if (settled) return;
    settled = true;
    cleanup();
    restore();
    toast.success("Put back");
  };

  function onBackground() {
    if (document.visibilityState === "hidden") run();
  }

  const timer = window.setTimeout(run, UNDO_SECONDS * 1000);
  document.addEventListener("visibilitychange", onBackground);
  window.addEventListener("pagehide", run);

  toastId = toast(
    () => (
      <span className="flex items-center gap-3">
        <Trash2Icon size={17} className="shrink-0 text-danger" />
        <span className="min-w-0 flex-1">{label}</span>
        <button
          type="button"
          onClick={undo}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-bold text-brand-text active:scale-95"
        >
          <RotateCcwIcon size={14} /> Undo
        </button>
      </span>
    ),
    { duration: UNDO_SECONDS * 1000 },
  );
};
