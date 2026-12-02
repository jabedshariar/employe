import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VTI Employee Management",
  description: "Vision Trade International employee attendance and management portal.",
  applicationName: "VTI Employee Management",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
