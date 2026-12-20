import { astraviaPluginFederation } from "@astravia-org/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		astraviaPluginFederation({
			name: "ppt_toolbox",
			entry: "./src/index.tsx",
		}),
	],
});
