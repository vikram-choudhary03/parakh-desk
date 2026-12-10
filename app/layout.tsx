import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Latin } from "next/font/google";
import "./globals.css";

const anekLatin = Anek_Latin({
  variable: "--font-anek-latin",
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  display: "swap",
});

const anekDeva = Anek_Devanagari({
  variable: "--font-anek-deva",
  subsets: ["devanagari"],
  axes: ["wdth"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Parakh: check the tip before you trust it",
  description:
    "A multi-agent research desk for first-time Indian investors. Every claim is sourced, every tip is checked. Education only, not investment advice.",
};

export const viewport: Viewport = {
  themeColor: "#f3f5f2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anekLatin.variable} ${anekDeva.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
