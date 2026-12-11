// globals.css must be the first import: see "Astryx" in AGENTS.md.
import "./globals.css";
import type { Metadata } from "next";
import { config } from "@/config";
import { Providers } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(config.domain),
  title: { default: config.appName, template: `%s | ${config.appName}` },
  description: config.appDescription,
  openGraph: { title: config.appName, description: config.appDescription, url: "/", siteName: config.appName },
  alternates: { canonical: "/" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={config.locale}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
