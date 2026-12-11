import "server-only";

import puppeteer, { type PDFOptions } from "puppeteer";
import { adminStorage } from "@/server/firebase";

const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** Renders the page as an A5 PDF, stores it and returns its path with a signed link. */
export async function createPdf(
  folder: "refund-documents" | "return-forms",
  html: string,
  options: Pick<PDFOptions, "landscape" | "margin">,
): Promise<{ filePath: string; url: string }> {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--no-first-run",
      "--no-zygote",
      "--single-process",
    ],
  });
  let pdf: Uint8Array;
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    pdf = await page.pdf({ format: "A5", printBackground: true, ...options });
  } finally {
    await browser.close();
  }

  const filePath = `${folder}/${crypto.randomUUID()}.pdf`;
  await adminStorage
    .bucket()
    .file(filePath)
    .save(Buffer.from(pdf), { metadata: { contentType: "application/pdf" } });
  return { filePath, url: await getPdfLink(filePath) };
}

export async function getPdfLink(filePath: string): Promise<string> {
  const [url] = await adminStorage
    .bucket()
    .file(filePath)
    .getSignedUrl({ action: "read", expires: Date.now() + LINK_LIFETIME_MS });
  return url;
}
