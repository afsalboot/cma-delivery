import { Capacitor, registerPlugin } from "@capacitor/core";

import api from "./api";
import { getShopSettings } from "./shopSettings";
import { buildBillPdf } from "./billPdf";

const isNative = () => Capacitor.isNativePlatform();

// App-local Android plugin (android/app/.../WhatsAppSharePlugin.java):
// opens one WhatsApp chat with a file attached. Missing on app versions
// before 1.0.8, which fall back to the share sheet.
const WhatsAppShare = registerPlugin("WhatsAppShare");

/** Digits with country code, for WhatsApp. 10-digit numbers are Indian (91). */
export const toWhatsappPhone = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");

  if (digits.length === 10) {
    return `91${digits}`;
  }

  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }

  return digits;
};

/** Open a WhatsApp chat with `text` typed in (app: hands off to WhatsApp). */
export const openWhatsappText = (phone, text) => {
  const url = `https://wa.me/${toWhatsappPhone(phone)}?text=${encodeURIComponent(text || "")}`;

  if (isNative()) {
    window.location.href = url;
  } else if (!window.open(url, "_blank")) {
    window.location.href = url;
  }
};

/**
 * Open WhatsApp with the text bill for this order's customer.
 * In the Android app the WebView hands wa.me links to WhatsApp, so navigate
 * directly (window.open there leaves the app on a dead page).
 */
export const sendBillOnWhatsapp = async (order) => {
  const phone = toWhatsappPhone(order?.customer?.phone);

  if (!phone) {
    throw new Error("This customer has no phone number saved");
  }

  if (isNative()) {
    const { data } = await api.get(`/whatsapp/${order._id}`, { params: { lang: getShopSettings().messageLanguage } });
    window.location.href = `https://wa.me/${phone}?text=${encodeURIComponent(data?.message || "")}`;
    return;
  }

  // Browsers block pop-ups opened after an await, so open the tab first.
  const tab = window.open("", "_blank");

  try {
    const { data } = await api.get(`/whatsapp/${order._id}`, { params: { lang: getShopSettings().messageLanguage } });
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
 * Share the bill as a PDF.
 * Android app: opens the customer's WhatsApp chat with the PDF attached;
 * if that can't be done (no phone, no WhatsApp, older app) the share sheet opens.
 * Browser: share sheet, or a download where sharing files isn't supported.
 * options.billName: name printed on the bill ("" = none).
 * @returns {Promise<"whatsapp" | "share" | "download">}
 */
export const shareBillPdf = async (order, options) => {
  const { doc, fileName } = await buildBillPdf(order, options);

  return sharePdf({ doc, fileName, title: `Bill ${order.invoiceNumber || ""}`.trim(), phone: order?.customer?.phone });
};

/**
 * Share any jsPDF document: straight to `phone`'s WhatsApp chat in the
 * Android app when possible, else the share sheet, else a download.
 * @returns {Promise<"whatsapp" | "share" | "download">}
 */
export const sharePdf = async ({ doc, fileName, title, phone: rawPhone }) => {
  if (isNative()) {
    if (!Capacitor.isPluginAvailable("Share") || !Capacitor.isPluginAvailable("Filesystem")) {
      throw new Error("Update the app to share PDFs");
    }

    // Destructure the modules: never resolve a promise with a plugin proxy.
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    const base64 = doc.output("datauristring").split(",")[1];
    const { uri } = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
    const phone = toWhatsappPhone(rawPhone);

    if (phone.length >= 11 && Capacitor.isPluginAvailable("WhatsAppShare")) {
      try {
        await WhatsAppShare.shareFile({ path: uri, phone, mimeType: "application/pdf" });
        return "whatsapp";
      } catch (error) {
        console.warn("Direct WhatsApp share failed, using the share sheet", error);
      }
    }

    try {
      await Share.share({ title, files: [uri], dialogTitle: `Send ${title}` });
    } catch (error) {
      // Closing the share sheet is not an error.
      if (!/cancel/i.test(String(error?.message || error))) {
        throw error;
      }
    }
    return "share";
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
    return "share";
  }

  doc.save(fileName);
  return "download";
};
