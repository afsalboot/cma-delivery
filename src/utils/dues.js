// Grouping for the Dues by area screen. Who owes how much is worked out on
// the server with the shared rule in src/lib/dues.js (GET /api/dues).

const areaKey = (place) => place.toLowerCase().replace(/\s+/g, " ").trim();

/** Dues grouped by place (case/space-insensitive), biggest area first. */
export const groupDuesByArea = (dues) => {
  const areas = new Map();

  dues.forEach((row) => {
    const key = areaKey(row.place) || "";

    if (!areas.has(key)) {
      areas.set(key, { key, name: row.place || "No place saved", total: 0, people: [] });
    }

    const area = areas.get(key);
    area.total += row.due;
    area.people.push(row);
  });

  return [...areas.values()].sort((a, b) => {
    // "No place saved" always last.
    if (!a.key !== !b.key) {
      return a.key ? -1 : 1;
    }
    return b.total - a.total;
  });
};
