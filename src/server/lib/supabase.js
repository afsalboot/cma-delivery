import { createClient } from "@supabase/supabase-js";

let client = null;

// Server-only client. Uses the secret / service_role key, which bypasses RLS,
// so it must never be imported from client components.
export const db = () => {
  if (client) {
    return client;
  }

  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Please add SUPABASE_URL and SUPABASE_SECRET_KEY");
  }

  client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return client;
};

export const unwrap = ({ data, error }) => {
  if (error) {
    throw new Error(error.message);
  }

  return data;
};

// PostgREST caps a single response (1000 rows by default), so page through.
// `build` must return a fresh, ordered query each call.
export const selectAll = async (build, pageSize = 1000) => {
  const rows = [];

  for (let from = 0; ; from += pageSize) {
    const page = unwrap(await build().range(from, from + pageSize - 1));

    rows.push(...page);

    if (page.length < pageSize) {
      return rows;
    }
  }
};
