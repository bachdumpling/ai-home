import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Sales Copilot",
  description: "Vietnam interior sales copilot"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${GeistSans.variable} theme`}>
      <body className="bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
