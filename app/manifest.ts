import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Infer-IQ",
    short_name: "Infer-IQ",
    start_url: "/",
    display: "standalone",
    theme_color: "#25141c",
    background_color: "#25141c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/app-icon.png", sizes: "192x192", type: "image/png" },
    ],
  };
}
