import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// base './' makes the build work on GitHub Pages, Netlify and Vercel alike.
// `npm run build:demo` makes one self-contained HTML file with in-browser demo data (dist-demo/).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'demo' ? [react(), viteSingleFile()] : [react()],
  base: './',
  build: { target: 'es2022', outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
}))
