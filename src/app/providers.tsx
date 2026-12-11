"use client";

import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { LinkProvider } from "@astryxdesign/core/Link";
import viVN from "@astryxdesign/core/locales/vi-VN.generated.js";
import { Theme } from "@astryxdesign/core/theme";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { defaultThemeSlug, themes } from "@/astryx-themes";
import { config } from "@/config";

// Imports src/astryx-themes.ts, which imports the theme's CSS. The root layout must
// import globals.css before this file: see "Astryx" in AGENTS.md.
export function Providers({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale={config.locale} messages={{ "vi-VN": viVN }}>
      <Theme theme={themes[defaultThemeSlug]}>
        <LinkProvider component={NextLink}>{children}</LinkProvider>
      </Theme>
    </InternationalizationProvider>
  );
}
