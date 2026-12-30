import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import { astraviaPluginFederation } from "@astravia-org/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    tailwindcss(),
    astraviaPluginFederation({
      name: "google_drive",
      entry: "./src/index.tsx",
      hostUi: true,
      hostThemeUi: true
    })
  ],
  build: { assetsInlineLimit: 0 },
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
  resolve: { dedupe: ["react", "react-dom"] },
  server: {
    fs: {
      allow: [fileURLToPath(new URL("../../../..", import.meta.url))]
    }
  },
  test: {
    environment: "jsdom",
    include: ["src/test/**/*.test.{ts,tsx}"],
    server: { deps: { inline: [/@astravia-org\/(theme-ui|ui)/] } }
  }
});
