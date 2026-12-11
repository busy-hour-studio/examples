import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Voice & Video Calls · BusyHour Example",
  description:
    "PAYG WebRTC voice & video calling backed by BusyHour Calls and Cloudflare Realtime SFU.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
