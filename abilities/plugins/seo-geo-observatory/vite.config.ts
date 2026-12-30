import tailwindcss from "@tailwindcss/vite";
import { astraviaPluginFederation } from "@astravia-org/plugin-vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [
    tailwindcss(),
    astraviaPluginFederation({
      name: "seo_geo_observatory",
      entry: "./src/index.tsx",
      hostUi: true,
      hostThemeUi: true,
    }),
  ],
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
      allow: [fileURLToPath(new URL("../../../..", import.meta.url))],
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/test/**/*.test.{ts,tsx}"],
    server: { deps: { inline: [/open-astravia\/packages\/(theme-ui|ui)/, /@radix-ui/, /radix-ui/] } },
  },
}));
