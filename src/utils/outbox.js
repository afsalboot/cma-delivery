"use client";

import { useSyncExternalStore } from "react";

import api from "./api";

// Changes made without internet (new orders, payments) wait here, saved on
// the phone, and are uploaded in order when the connection is back.
// Every job carries an id the server uses to apply it only once, so a retry
// after a lost reply is safe.

const STORAGE_KEY = "cma.outbox";

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

let state = { jobs: [], syncing: false, loaded: false };
const listeners = new Set();
const syncedListeners = new Set();

const ensureLoaded = () => {
  if (!state.loaded && typeof window !== "undefined") {
    state = { ...state, jobs: read(), loaded: true };
  }
};

const setState = (patch) => {
  state = { ...state, ...patch };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.jobs));
  } catch {
    // Storage full: the job still runs this session.
  }

  listeners.forEach((listener) => listener());
};

export const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** No reply from the server at all (no signal, timeout), not an error reply. */
export const isNetworkError = (error) =>
  Boolean(error) &&
  !error.response &&
  (error.code === "ERR_NETWORK" ||
    error.code === "ECONNABORTED" ||
    error.code === "ETIMEDOUT" ||
    error.message === "Network Error" ||
    (typeof navigator !== "undefined" && navigator.onLine === false));

/**
 * Save a change to upload later.
 * @param {{ kind: "delivery"|"payment", url: string, body: object, label: string, deliveryId?: string }} job
 */
export const enqueue = (job) => {
  ensureLoaded();
  setState({ jobs: [...state.jobs, { id: newId(), createdAt: new Date().toISOString(), error: null, ...job }] });
};

export const discardJob = (id) => {
  ensureLoaded();
  setState({ jobs: state.jobs.filter((job) => job.id !== id) });
};

/** Called with the number of jobs uploaded, after a sync that uploaded any. */
export const onOutboxSynced = (listener) => {
  syncedListeners.add(listener);
  return () => syncedListeners.delete(listener);
};

let running = null;

/**
 * Upload waiting jobs, oldest first. Stops at the first one that fails:
 * later jobs may depend on it (a payment for an order saved offline).
 * A job the server rejects keeps its error and waits for Retry or Discard.
 */
export const flushOutbox = ({ retryFailed = false } = {}) => {
  ensureLoaded();

  if (running) {
    return running;
  }

  if (state.jobs.length === 0 || (!retryFailed && state.jobs[0].error)) {
    return Promise.resolve(0);
  }

  running = (async () => {
    let uploaded = 0;
    setState({ syncing: true });

    try {
      while (state.jobs.length > 0) {
        const job = state.jobs[0];

        if (job.error && !retryFailed) {
          break;
        }

        try {
          await api.post(job.url, job.body, { timeout: 20000 });
          uploaded += 1;
          setState({ jobs: state.jobs.filter((item) => item.id !== job.id) });
        } catch (error) {
          if (!isNetworkError(error)) {
            const message = error?.response?.data?.message || error?.message || "Upload failed";
            setState({ jobs: state.jobs.map((item) => (item.id === job.id ? { ...item, error: message } : item)) });
          }
          break;
        }
      }
    } finally {
      setState({ syncing: false });
      running = null;
    }

    if (uploaded > 0) {
      syncedListeners.forEach((listener) => listener(uploaded));
    }

    return uploaded;
  })();

  return running;
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const EMPTY = { jobs: [], syncing: false, loaded: false };

/** { jobs, syncing } for screens. */
export const useOutbox = () =>
  useSyncExternalStore(
    subscribe,
    () => {
      ensureLoaded();
      return state;
    },
    () => EMPTY,
  );

/** Jobs waiting for one order (to show "waiting to upload" on it). */
export const pendingForDelivery = (jobs, deliveryId) => jobs.filter((job) => job.deliveryId === deliveryId);

/** Waiting jobs right now (outside React). */
export const getOutboxJobs = () => {
  ensureLoaded();
  return state.jobs;
};
