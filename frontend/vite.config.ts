import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Le backend n'autorise (CORS) que l'origine http://localhost:5173 en développement.
  // strictPort : si 5173 est occupé, Vite échoue clairement au lieu de glisser
  // silencieusement sur 5174, origine que l'API refuserait.
  server: { port: 5173, strictPort: true },
})
