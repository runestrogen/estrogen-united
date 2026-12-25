import { defineConfig } from "vite";
import { resolve } from "node:path";
import { estrRpcDevPlugin } from "./server/http/vite-rpc-plugin.js";

export default defineConfig({
  root: "dashboard",
  envDir: resolve("."),
  plugins: [estrRpcDevPlugin()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
  build: {
    rolldownOptions: {
      input: {
        home: resolve("dashboard/index.html"),
        terminal: resolve("dashboard/terminal.html"),
        litepaper: resolve("dashboard/litepaper.html"),
        about: resolve("dashboard/about.html"),
        buy: resolve("dashboard/buy.html"),
        organizations: resolve("dashboard/organizations.html"),
        faq: resolve("dashboard/faq.html"),
        mining: resolve("dashboard/mining.html"),
        relaunch: resolve("dashboard/relaunch.html"),
        notFound: resolve("dashboard/404.html"),
      },
    },
    outDir: "../dist",
    emptyOutDir: true,
  },
});
