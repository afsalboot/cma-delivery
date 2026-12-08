import { Capacitor } from "@capacitor/core";

import api from "./api";
import { buildBillPdf } from "./billPdf";

const isNative = () => Capacitor.isNativePlatform();

/**
 * Open WhatsApp with the text bill for this order's customer.
 * In the Android app the WebView hands wa.me links to WhatsApp, so navigate
 * directly (window.open there leaves the app on a dead page).
 */
export const sendBillOnWhatsapp = async (order) => {
  const phone = String(order?.customer?.phone || "").replace(/\D/g, "");

  if (!phone) {
    throw new Error("This customer has no phone number saved");
  }

  if (isNative()) {
    const { data } = await api.get(`/whatsapp/${order._id}`);
    window.location.href = `https://wa.me/${phone}?text=${encodeURIComponent(data?.message || "")}`;
    return;
  }

  // Browsers block pop-ups opened after an await, so open the tab first.
  const tab = window.open("", "_blank");

  try {
    const { data } = await api.get(`/whatsapp/${order._id}`);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(data?.message || "")}`;

    if (tab) {
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
};

/**
 * Share the bill as a PDF (pick WhatsApp in the share sheet).
 * options.billName: name printed on the bill ("" = none).
 * Falls back to downloading the PDF where sharing files isn't supported.
 */
export const shareBillPdf = async (order, options) => {
  const { doc, fileName } = await buildBillPdf(order, options);
  const title = `Bill ${order.invoiceNumber || ""}`.trim();

  if (isNative()) {
    if (!Capacitor.isPluginAvailable("Share") || !Capacitor.isPluginAvailable("Filesystem")) {
      throw new Error("Update the app to share bills as PDF");
    }

    // Destructure the modules: never resolve a promise with a plugin proxy.
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    const base64 = doc.output("datauristring").split(",")[1];
    const { uri } = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });

    try {
      await Share.share({ title, files: [uri], dialogTitle: "Send bill" });
    } catch (error) {
      // Closing the share sheet is not an error.
      if (!/cancel/i.test(String(error?.message || error))) {
        throw error;
      }
    }
    return;
  }

  const file = new File([doc.output("blob")], fileName, { type: "application/pdf" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title, files: [file] });
    } catch (error) {
      if (error?.name !== "AbortError") {
        throw error;
      }
    }
    return;
  }

  doc.save(fileName);
};
