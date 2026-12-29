import tailwindcss from "@tailwindcss/vite";
import { astraviaPluginFederation } from "@astravia-org/plugin-vite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [
    {
      // The packer collects dist/assets, so the pinned service bundle travels there byte for byte.
      name: "dbx-observatory-service",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "assets/dbx-service.cjs",
          source: readFileSync(new URL("service/dbx-service.cjs", import.meta.url)),
        });
      },
    },
    tailwindcss(),
    astraviaPluginFederation({
      name: "dbx_observatory",
      entry: "./src/index.tsx",
      hostUi: true,
      hostThemeUi: true,
    }),
  ],
  build: { assetsInlineLimit: 0 },
  esbuild: { jsx: "automatic", jsxImportSource: "react" },
  resolve: {
    dedupe: ["react", "react-dom"],
    // Vitest runs linked `@astravia-org/ui` packages from `.tooling`, whose own react copy differs.
    ...(mode === "test"
      ? {
          alias: [
            { find: /^react$/, replacement: fileURLToPath(new URL("./node_modules/react/index.js", import.meta.url)) },
            { find: /^react\/jsx-runtime$/, replacement: fileURLToPath(new URL("./node_modules/react/jsx-runtime.js", import.meta.url)) },
            { find: /^react\/jsx-dev-runtime$/, replacement: fileURLToPath(new URL("./node_modules/react/jsx-dev-runtime.js", import.meta.url)) },
            { find: /^react-dom$/, replacement: fileURLToPath(new URL("./node_modules/react-dom/index.js", import.meta.url)) },
            { find: /^react-dom\/client$/, replacement: fileURLToPath(new URL("./node_modules/react-dom/client.js", import.meta.url)) },
          ],
        }
      : {}),
  },
  server: {
    fs: {
      // The host design system is linked from `.tooling/open-astravia` outside the plugin directory.
      allow: [fileURLToPath(new URL("../../../..", import.meta.url))],
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/test/**/*.test.{ts,tsx}"],
    // Host components import `?url` icon assets from the tooling directory; let vite handle them.
    server: { deps: { inline: [/open-astravia\/packages\/(theme-ui|ui)/, /@radix-ui/, /radix-ui/] } },
  },
}));
