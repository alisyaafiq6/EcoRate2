import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Permintaan ke /api diteruskan ke backend. 127.0.0.1 dipakai (bukan
    // "localhost") supaya tidak salah alamat IPv6 di Node versi baru.
    proxy: {
      "/api": "http://127.0.0.1:3001",
    },
  },
});