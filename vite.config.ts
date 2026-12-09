import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// En GitHub Pages la web vive en https://cchavero695-a11y.github.io/Line-time/
export default defineConfig({
  base: '/Line-time/',
  plugins: [react(), tailwindcss()],
})
