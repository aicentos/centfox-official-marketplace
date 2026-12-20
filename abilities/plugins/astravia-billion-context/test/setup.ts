import { vi } from "vitest";

// Tests run from source. In Astravia the bundle is loaded from the installed package's dist/ directory.
vi.mock("../src/package-location", async (original) => ({
  ...(await original<typeof import("../src/package-location")>()),
  bundleUrl: "astravia-plugin://astravia-billion-context/versions/0.2.0/dist/assets/index-abc123.js?v=0.2.0&reload=1"
}));
