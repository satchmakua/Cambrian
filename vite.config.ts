import { resolve } from 'node:path';
import { defineConfig, normalizePath } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Every file the build asks for is asked for relative to the page, so one build runs wherever its folder
  // is put: at a site's root, or under a path (GitHub Pages serves the game from /Cambrian/). The dev server
  // is unchanged: there a relative base means the root.
  base: './',
  // The dependency cache lives in the checkout, not in node_modules: a second checkout (a git
  // worktree with node_modules linked to this one's) running its own dev server would otherwise share
  // the cache and overwrite it — both servers then hand out mismatched copies of React.
  cacheDir: '.vite',
  server: {
    // Other checkouts kept in a dot-folder of this one are not its sources: edits there must not
    // reload this server's pages. Anchored to this checkout's own dot-folders, since a worktree's root
    // lies inside one of the main checkout's: there an unanchored '**/.*/**' matches every
    // file, and the server keeps serving the first version of each module it read. (A glob, so
    // forward slashes even on Windows.)
    watch: { ignored: [normalizePath(resolve(__dirname, '.*')) + '/**'] },
    // Pin a dedicated port so the dev URL is predictable. Sibling projects float up
    // from 5173 and collide, so Cambrian gets its own. strictPort makes a conflict
    // fail loudly (e.g. a second `npm run dev`) instead of silently moving the URL.
    // The preview/launch harness can still override with the PORT env var.
    port: Number(process.env.PORT) || 5180,
    strictPort: true,
  },
});
