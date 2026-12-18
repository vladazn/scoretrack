import type { Metadata, Viewport } from "next";
import { Baloo_2, Caveat_Brush, Chewy, Shantell_Sans } from "next/font/google";
import { IdentityProvider } from "@/components/identity-provider";
import "./globals.css";

// Bubbly and unmistakable, for titles — the app's own voice.
const title = Chewy({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-title-face",
  display: "swap",
});

// Chunky and bouncy, for chrome: scores, buttons, labels.
const display = Baloo_2({
  subsets: ["latin"],
  variable: "--font-display-face",
  display: "swap",
});

// A fat brush pen for card titles and asides — the diary voice.
const hand = Caveat_Brush({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-hand-face",
  display: "swap",
});

// Informal and wonky but built for running text, so notes and form fields
// keep their personality without becoming hard work.
const body = Shantell_Sans({
  subsets: ["latin"],
  variable: "--font-body-face",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ScoreTrack",
  description: "A two-column sticker scorecard for settling domestic disputes.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFF8E7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${title.variable} ${display.variable} ${hand.variable} ${body.variable}`}>
      <body>
        <IdentityProvider>{children}</IdentityProvider>
      </body>
    </html>
  );
}
