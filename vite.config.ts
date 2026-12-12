import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: "dashboard",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/rpc": {
        target: "https://api.mainnet-beta.solana.com",
        changeOrigin: true,
        rewrite: path => path.replace(/^\/rpc/, "") || "/",
        configure: proxy => {
          proxy.on("proxyReq", proxyReq => {
            proxyReq.removeHeader("origin");
          });
        },
      },
    },
  },
  build: {
    rolldownOptions: {
      input: {
        home: resolve("dashboard/index.html"),
        terminal: resolve("dashboard/terminal.html"),
        litepaper: resolve("dashboard/litepaper.html"),
                         about: resolve("dashboard/about.html")
      },
    },
    outDir: "../dist",
    emptyOutDir: true,
  },
});
