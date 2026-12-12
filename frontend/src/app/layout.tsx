import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signal Messenger",
  icons: { icon: "/signal.svg" },
  description: "A Signal-inspired real-time messaging platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
