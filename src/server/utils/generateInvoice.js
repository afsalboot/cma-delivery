import { nextInvoiceSequence } from "../db";

// The database function bumps a counter atomically and never returns a number
// lower than the highest existing INV-#### invoice.
const generateInvoiceNumber = async () => {
  const sequence = await nextInvoiceSequence();

  return `INV-${String(sequence).padStart(4, "0")}`;
};

export default generateInvoiceNumber;
