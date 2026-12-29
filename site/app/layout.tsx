import type { Metadata } from "next";
import "lenis/dist/lenis.css";
import "./globals.css";
import "./style.css";

const url =
  process.env.VERCEL_ENV === "production"
    ? "https://chrome.sebmand.al/"
    : "https://sebmandal.github.io/sebastians-chrome-suite/";
const title = "Sebastian's Chrome Suite | Make Chrome usable again";
const description =
  "Watch fullscreen video inside a Chrome window and use Ctrl+K or Cmd+K to search the site you're on.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    title,
    description,
    url,
    type: "website",
    images: [
      {
        url: url + "share.png",
        width: 1200,
        height: 630,
        alt: "Make Chrome usable again. Sebastian's Chrome Suite over a green hillside under a blue sky.",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body id="top">{children}</body>
    </html>
  );
}
