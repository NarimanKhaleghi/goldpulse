/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { APP_NAME } from "../shared/src/constants";

// Relative base so the built app works from any GitHub Pages sub-path.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // app-config.json is intentionally NOT precached: it is the runtime knob
      // users edit without rebuilding, so a stale service-worker copy would
      // pin the old API URL. It is fetched with cache:"no-store" instead.
      includeAssets: ["fonts/Vazirmatn-Regular.woff2", "fonts/Vazirmatn-Bold.woff2"],
      manifest: {
        name: `${APP_NAME} — مانیتورینگ لحظه‌ای بازار طلا`,
        short_name: APP_NAME,
        description: "قیمت لحظه‌ای پلتفرم‌های فروش آنلاین طلا در ایران، انس جهانی و تتر",
        lang: "fa",
        dir: "rtl",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "portrait",
        background_color: "#0b0f17",
        theme_color: "#d4af37",
        icons: [
          { src: "./icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "./icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "./icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            // snapshot API: network-first with short timeout, cached for offline
            urlPattern: /\/api\/snapshot(\?.*)?$/,
            handler: "NetworkFirst",
            options: {
              cacheName: "goldpulse-snapshot",
              networkTimeoutSeconds: 6,
              expiration: { maxEntries: 8, maxAgeSeconds: 86400 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
});
