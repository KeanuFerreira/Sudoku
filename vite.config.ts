import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative paths, so the build works at any address: a domain root or a folder like /sudoku/.
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Without this, an update replaces the files of a first visit while that page is still using them.
        clientsClaim: true,
      },
      manifest: {
        name: "Sudoku",
        short_name: "Sudoku",
        description: "Sudoku with tips that teach, five difficulties and quick notes.",
        display: "standalone",
        start_url: "./",
        scope: "./",
        background_color: "#eceeec",
        theme_color: "#eceeec",
        categories: ["games", "puzzle"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 30_000 },
});
