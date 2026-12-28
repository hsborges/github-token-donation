import Box from "@mui/material/Box";
import type { Metadata, Viewport } from "next";
import type * as React from "react";
import SideDrawer from "@/components/SideDrawer";
import ThemeRegistry from "@/components/ThemeRegistry/ThemeRegistry";
import { getDictionary } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";

import "./globals.css";

const { app } = getDictionary("en");

export const metadata: Metadata = {
  title: { default: app.name, template: `%s · ${app.name}` },
  description: app.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2f7d7c" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1716" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <I18nProvider>
          <ThemeRegistry>
            <Box sx={{ display: { md: "flex" }, minHeight: "100dvh" }}>
              <SideDrawer />
              <Box
                component="main"
                sx={{
                  flexGrow: 1,
                  minWidth: 0,
                  px: { xs: 2, sm: 4, lg: 8 },
                  py: { xs: 3, md: 6 },
                }}
              >
                {children}
              </Box>
            </Box>
          </ThemeRegistry>
        </I18nProvider>
      </body>
    </html>
  );
}
