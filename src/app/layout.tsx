import "./globals.css";
import type { Metadata, Viewport } from "next";

const description =
  "JACOBI uses Bright Data to audit public-web pricing across controlled digital identities, preserving evidence and producing an exploratory audit score in a reproducible case file.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://jacobi.local"),
  title: {
    default: "JACOBI — Multi-Identity Pricing Audit",
    template: "%s · JACOBI",
  },
  description,
  applicationName: "JACOBI",
  keywords: [
    "pricing audit",
    "price differential",
    "market intelligence",
    "Bright Data",
    "web data",
    "compliance",
    "consumer protection",
  ],
  authors: [{ name: "JACOBI" }],
  openGraph: {
    title: "JACOBI — Multi-Identity Pricing Audit",
    description,
    type: "website",
    siteName: "JACOBI",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "JACOBI — Multi-Identity Pricing Audit",
    description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0a0e14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-bg text-fg antialiased">{children}</body>
    </html>
  );
}
