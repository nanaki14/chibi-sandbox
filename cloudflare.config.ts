import { defineConfig } from "cf/config";

// A Worker with static assets only: `pnpm deploy` serves the build output in dist/.
// public/_headers adds X-Robots-Tag: noindex to every response, and index.html has a robots meta tag too.
export default defineConfig({
  worker: {
    name: "kasu-zatsugaku",
    compatibilityDate: "2026-12-01",
    assets: {
      // One screen only, so unknown paths get index.html.
      notFoundHandling: "single-page-application",
    },
  },
});
