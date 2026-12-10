const fieldLabels = {
  phone: "Phone number",
  name: "Name",
  customerName: "Customer name",
  place: "Place",
  totalAmount: "Amount",
};

const friendlyRequiredMessage = (message) => {
  const pathMatch = message.match(/Path `([^`]+)` is required/i);
  const validationMatch = message.match(/validation failed: ([^:]+):/i);
  const field = pathMatch?.[1] || validationMatch?.[1];

  if (!field) {
    return null;
  }

  const label = fieldLabels[field] || field.replace(/([A-Z])/g, " $1");
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} is required`;
};

export const getErrorMessage = (error, fallback = "Something went wrong. Try again.") => {
  // No reply from the server at all: the phone is offline or the server is unreachable.
  if (error && typeof error === "object" && !error.response && (error.code === "ERR_NETWORK" || error.message === "Network Error")) {
    return "No internet. Check your connection and try again.";
  }

  if (error?.code === "ECONNABORTED" || /timeout/i.test(error?.message || "")) {
    return "The server is taking too long. Try again.";
  }

  if (error?.response?.status >= 500 && !error.response.data?.message) {
    return "The server had a problem. Try again in a minute.";
  }

  const message =
    error?.response?.data?.message ||
    error?.message ||
    (typeof error === "string" ? error : "") ||
    fallback;

  if (/validation failed/i.test(message) || /Path `.*` is required/i.test(message)) {
    return friendlyRequiredMessage(message) || "Some boxes are empty. Fill them in and try again.";
  }

  if (/duplicate key/i.test(message) || /E11000/i.test(message)) {
    return "This is already saved.";
  }

  // Raw server or database text means nothing to the user.
  if (/internal server error|fetch failed|ECONN|violates|invalid input syntax|syntax error|does not exist|PGRST|JWT|permission denied|null value|unexpected token|undefined|is not a function/i.test(message)) {
    return "The server had a problem. Try again in a minute.";
  }

  if (message.length > 120) {
    return fallback;
  }

  return message;
};
