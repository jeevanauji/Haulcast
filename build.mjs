import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await copyFile("public/index.html", "dist/index.html");
await build({
  entryPoints: ["src/app.jsx"],
  bundle: true,
  minify: true,
  loader: { ".png": "file", ".woff2": "file" },
  outfile: "dist/app.js",
});
