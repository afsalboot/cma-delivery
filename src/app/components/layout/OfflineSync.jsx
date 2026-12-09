"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiAlertTriangle, FiRefreshCw, FiTrash2, FiUploadCloud, FiWifiOff } from "react-icons/fi";

import { loadDeliveries, markOrderTotalsStale } from "@/context/DeliveryContext";
import { discardJob, flushOutbox, onOutboxSynced, useOutbox } from "@/utils/outbox";
import { formatDateTime } from "@/utils/format";
import { invalidateQueries } from "@/utils/queryCache";
import { Button, Sheet, cn } from "../ui/kit";

const RETRY_EVERY_MS = 20000;

const useOnline = () => {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
};

/**
 * Uploads changes saved without internet (on start, when the connection is
 * back, when the app comes to the front, and every 20 s while any wait), and
 * shows a bar while there is something waiting or no connection.
 */
export default function OfflineSync() {
  const { jobs, syncing } = useOutbox();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const failed = jobs.find((job) => job.error);
  const count = jobs.length;

  useEffect(
    () =>
      onOutboxSynced((uploaded) => {
        toast.success(uploaded === 1 ? "1 saved change uploaded" : `${uploaded} saved changes uploaded`);
        loadDeliveries();
        markOrderTotalsStale();
        invalidateQueries("places");
      }),
    [],
  );

  useEffect(() => {
    if (count === 0) {
      return undefined;
    }

    const tryNow = () => {
      if (document.visibilityState === "visible") {
        flushOutbox();
      }
    };

    tryNow();
    const timer = window.setInterval(tryNow, RETRY_EVERY_MS);
    window.addEventListener("online", tryNow);
    document.addEventListener("visibilitychange", tryNow);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", tryNow);
      document.removeEventListener("visibilitychange", tryNow);
    };
  }, [count]);

  if (count === 0 && online) {
    return null;
  }

  const text = failed
    ? `${count === 1 ? "1 change" : `${count} changes`} could not upload`
    : count > 0
      ? `${count === 1 ? "1 change" : `${count} changes`} saved on phone${syncing ? ", uploading…" : online ? "" : " · no internet"}`
      : "No internet. New orders and payments will be saved on the phone.";

  const Icon = failed ? FiAlertTriangle : count > 0 ? (syncing ? FiRefreshCw : FiUploadCloud) : FiWifiOff;

  return (
    <>
      <button
        type="button"
        onClick={() => count > 0 && setOpen(true)}
        className={cn(
          "mb-3 flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium",
          failed ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
        )}
      >
        <Icon size={16} className={cn("shrink-0", syncing && "animate-spin")} />
        <span className="min-w-0 flex-1">{text}</span>
        {count > 0 && <span className="shrink-0 font-semibold underline">View</span>}
      </button>

      <Sheet
        open={open && count > 0}
        onClose={() => setOpen(false)}
        title="Saved on phone"
        subtitle="Uploaded automatically when the internet is back"
        footer={
          <Button
            block
            size="lg"
            icon={FiRefreshCw}
            loading={syncing}
            loadingText="Uploading"
            onClick={() => flushOutbox({ retryFailed: true })}
          >
            Upload now
          </Button>
        }
      >
        <ul className="divide-y divide-line">
          {jobs.map((job) => (
            <li key={job.id} className="flex items-start gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{job.label}</span>
                <span className="block text-sm text-subtle">Saved {formatDateTime(job.createdAt)}</span>
                {job.error && <span className="mt-1 block text-sm text-danger">{job.error}</span>}
              </span>
              {job.error && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Discard this change? It will not be uploaded.")) {
                      discardJob(job.id);
                      loadDeliveries();
                    }
                  }}
                  aria-label="Discard this change"
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-danger hover:bg-danger-soft"
                >
                  <FiTrash2 size={17} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
