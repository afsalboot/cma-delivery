// Shared display formatting so every screen shows money and dates the same way.

const currency0 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatCurrency = (value) => currency0.format(Number(value || 0));

export const toDate = (value) => (value ? new Date(value) : null);

export const formatDate = (value) => {
  const date = toDate(value);

  return date
    ? date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
};

export const formatTime = (value) => {
  const date = toDate(value);

  return date
    ? date.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
};

export const formatDateTime = (value) => {
  const date = toDate(value);

  return date ? `${formatDate(date)}, ${formatTime(date)}` : "—";
};

export const getDateKey = (value) => {
  const date = new Date(value);

  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

export const isToday = (value) => getDateKey(value) === getDateKey(new Date());

export const formatDateHeading = (value) => {
  const date = new Date(value);
  const yesterday = new Date();

  yesterday.setDate(yesterday.getDate() - 1);

  if (isToday(date)) {
    return "Today";
  }

  if (getDateKey(date) === getDateKey(yesterday)) {
    return "Yesterday";
  }

  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

// Shows the date only when it is not today, e.g. "4:30 pm" or "3 Jun, 4:30 pm".
export const formatSmartDateTime = (value) => {
  const date = toDate(value);

  if (!date) {
    return "—";
  }

  if (isToday(date)) {
    return formatTime(date);
  }

  const sameYear = date.getFullYear() === new Date().getFullYear();

  return `${date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  })}, ${formatTime(date)}`;
};

export const getGreeting = () => {
  const hour = new Date().getHours();

  if (hour < 12) {
    return "Good morning";
  }

  if (hour < 17) {
    return "Good afternoon";
  }

  return "Good evening";
};

export const getInitials = (name = "") =>
  String(name)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";
