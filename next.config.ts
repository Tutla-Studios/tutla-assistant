import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // @tutla/design ships TypeScript source with "use client" directives.
  transpilePackages: ["@tutla/design"],
  serverExternalPackages: [
    "discord.js",
    "@discordjs/ws",
    "@discordjs/rest",
    "@discordjs/core",
    "@discordjs/util",
    "@discordjs/builders",
    "@discordjs/collection",
    "bufferutil",
    "utf-8-validate",
    "zlib-sync",
    "@discordjs/voice",
    "@snazzah/davey",
    "prism-media",
    "opusscript",
    "@napi-rs/canvas",
  ],
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
