import { nextInvoiceSequence, numbering } from "../db";

// Order numbers follow the rules in Settings (prefix, date, digits, restart,
// next number), made atomically in the database. If the database is older
// than those rules (migration 0008 not run), the old INV-#### numbers are used.
const generateInvoiceNumber = async () => {
  try {
    return await numbering.next("order");
  } catch (error) {
    if (!/next_document_number|could not find|does not exist/i.test(String(error?.message))) {
      throw error;
    }

    const sequence = await nextInvoiceSequence();
    return `INV-${String(sequence).padStart(4, "0")}`;
  }
};

export default generateInvoiceNumber;
