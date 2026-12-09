import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ToastProvider } from "@/components/overlays";
import { Footer, Header } from "@/components/shell";
import { themeInitScript } from "@/components/theme";
import "./globals.css";

// Google Fonts (self-hosted by next/font): Inter is the fallback after the Apple system font.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://eventpilot-ai-sandy.vercel.app"),
  title: { default: "EventPilot AI — Plan an event in under a minute", template: "%s · EventPilot AI" },
  description:
    "Plan any event in India with three AI agents: Mastermind plans, Workhorse builds the schedule, ₹ budget and checklist, and Devil's Advocate catches mistakes. Code checks make sure the numbers always add up.",
  applicationName: "EventPilot AI",
  openGraph: {
    title: "EventPilot AI",
    description: "Three AI agents plan your event and check each other's work.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ToastProvider>
          <Header />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
