import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
  // The app entry HTML lives in src/client, not the repository root.
  root: "src/client",
  plugins: [react(), tailwind()],
  build: {
    outDir: "../../dist-local",
    emptyOutDir: true,
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
