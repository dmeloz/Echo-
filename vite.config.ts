import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// En ligne sur GitHub Pages, l'app vit dans /Echo-/ ; en local, à la racine.
const atelier = !!process.env.ATELIER;
// VITE_LABO=1 : la maquette interne (Cuisine refaite à part), avec sa propre base et sans foyer, publiée en page privée.
const labo = !!process.env.VITE_LABO;
// Des noms de fichiers fixes : la page privée se remplace sans tout relister.
const base = atelier || labo ? "./" : process.env.BASE || "/";

const maintenant = new Date();
const dateVersion = maintenant.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Zurich" })
  + " à " + maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });

export default defineConfig({
  base,
  // ATELIER=1 : construit aussi l'atelier de design (outil de travail, publié à part), dans dist-atelier, sans mise en cache.
  build: atelier ? { outDir: "dist-atelier", rollupOptions: { input: { index: "index.html", atelier: "atelier.html" } } } : labo ? { outDir: "dist-labo", rollupOptions: { output: { entryFileNames: "assets/[name].js", chunkFileNames: "assets/[name].js", assetFileNames: "assets/[name][extname]" } } } : {},
  define: {
    "import.meta.env.VITE_LABO": JSON.stringify(labo ? "1" : ""), // vide : le code de la maquette sort de la vraie app
    __DATE_VERSION__: JSON.stringify(dateVersion),
    __CODE_VERSION__: JSON.stringify((process.env.GITHUB_SHA || "").slice(0, 7)),
  },
  plugins: [
    react(),
    // ESSAI=1 : l'app s'ouvre sur des données inventées, remises à chaque ouverture (essais sur un simulateur). Jamais en ligne.
    ...(process.env.ESSAI ? [{ name: "essai", transformIndexHtml: { order: "pre" as const, handler: (h: string) => h.replace("/src/main.tsx", "/essais/donnees.ts") } }] : []),
    // L'app s'installe sur l'écran d'accueil de l'iPhone et marche sans réseau.
    VitePWA({
      disable: atelier || labo || !!process.env.ESSAI,
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Echo · notre foyer",
        short_name: "Echo",
        description: "Les tâches, la maison, la cuisine et le budget du foyer, à deux.",
        lang: "fr",
        theme_color: "#f2f6f8",
        background_color: "#f2f6f8",
        display: "standalone",
        start_url: ".",
        scope: ".",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Le lecteur de code-barres (≈ 1 Mo, .wasm) n'est pas gardé d'avance : il se télécharge au premier scan,
        // puis reste sur le téléphone (cache « code-barres ») pour marcher hors ligne ensuite.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        runtimeCaching: [{ urlPattern: /\.wasm$/, handler: "CacheFirst", options: { cacheName: "code-barres", expiration: { maxEntries: 4 } } }],
        importScripts: ["push.js"], // push.js : les rappels
      },
    }),
  ],
});
