import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Davinci competentiedatabase",
  description: "Vaardigheden, ervaring en beschikbaarheid van Davinci-collega's",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
