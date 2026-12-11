// vite.config.ts
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

process.env.NODE_ENV = process.env.NODE_ENV || "development";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    base: "/",
    server: { host: "::", port: 8080 },
    plugins: [
      react(),
      mode === "development" && componentTagger(),
      VitePWA({
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.ts",
        registerType: "autoUpdate",
        injectRegister: "auto",
        includeAssets: [
          "favicon.ico",
          "apple-touch-icon.png",
          "pwa-192x192.png",
          "pwa-512x512.png",
          "maskable-icon.png",
        ],
        manifest: {
          name: "Medrae Nursing",
          short_name: "Medrae Nursing",
          description:
            "Structured NCK-style exam practice with 6,500+ questions",
          theme_color: "#4ade80",
          background_color: "#ffffff",
          display: "standalone",
          orientation: "portrait",
          scope: "/",
          start_url: "/",
          categories: ["education", "medical", "health", "reference"],
          lang: "en",
          dir: "ltr",
          icons: [
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
            { src: "maskable-icon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
            { src: "apple-touch-icon.png", sizes: "180x180", type: "image/png" },
          ],
          screenshots: [
            {
              src: "/screenshot-mobile.png",
              sizes: "360x640",
              type: "image/png",
              platform: "wide",
              label: "Medrae Nursing - Home Screen",
            },
          ],
        },
        injectManifest: {
          // Only CSS, HTML, icons, fonts get precached.
          // JS is NEVER precached — it's runtime-cached instead.
          // This runs in our hand-written sw.ts, so no plugin bug.
          globPatterns: [
            "**/*.{css,html,ico,svg,woff2,woff,png,webmanifest}",
          ],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: "module",
        },
      }),
    ].filter(Boolean),
    resolve: {
      alias: { "@": path.resolve(__dirname, "./src") },
    },
    build: {
      sourcemap: true,
      chunkSizeWarningLimit: 12000,
      rollupOptions: {
        output: {
          manualChunks: {
            pdfjs: ["pdfjs-dist"],
            lottie: ["lottie-web"],
            supabase: ["@supabase/supabase-js"],
            charts: ["recharts"],
            "react-vendor": ["react", "react-dom", "react-router-dom"],
          },
        },
      },
    },
  };
});