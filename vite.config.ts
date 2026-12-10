import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: "sandbox/web",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
});
