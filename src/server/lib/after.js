// Work that may finish after the HTTP response is sent (Next's `after`), so
// the user doesn't wait for it. Outside a request (scripts/tests) it simply
// runs in the background. Errors are logged, never thrown at the caller.
import { after } from "next/server";

export const runAfterResponse = (task) => {
  const run = () => Promise.resolve().then(task).catch((error) => console.error("Background task failed", error));

  try {
    after(run);
  } catch {
    run();
  }
};
