import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [
    {
      name: "game-dev",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler: (html) => html.replace("./build/game.js", "./src/main.ts"),
      },
    },
  ],
  build: {
    outDir: "build",
    rollupOptions: {
      input: "src/main.ts",
      output: { entryFileNames: "game.js" },
    },
  },
});
