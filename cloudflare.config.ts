import { defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
  worker: {
    name: "uc-entrepreneurship-hub",
    compatibilityDate: "2026-05-06",
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
});
