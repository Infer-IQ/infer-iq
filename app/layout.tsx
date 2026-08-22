import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "@fontsource-variable/manrope";

import { AppShell } from "@/src/navigation/app-shell";

import "./globals.css";

const manrope = Manrope({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-manrope",
});

const themeBootScript = `
  (function () {
    var storageKey = "infer-iq-theme";
    var theme;

    try {
      theme = window.localStorage.getItem(storageKey);
    } catch {}

    if (theme !== "light" && theme !== "dark") {
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  })();
`;

export const metadata: Metadata = {
  title: "Infer-IQ — How sure are you?",
  description:
    "Infer-IQ is a competitive deduction game where clues, confidence, and timing decide the room.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      className={manrope.variable}
      data-scroll-behavior="smooth"
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
