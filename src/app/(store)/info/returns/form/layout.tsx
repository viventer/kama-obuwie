import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isReturnFormOpen } from "@/modules/returns/server/service";

// Not linked from anywhere until the launch of F8.
export const metadata: Metadata = {
  title: "Zwrot",
  robots: { index: false, follow: false },
};

/** Every step of the customer's return form. 404 without the InPost keys, read when the server runs, not at build. */
export default async function ReturnFormLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  if (!isReturnFormOpen()) notFound();
  return children;
}
