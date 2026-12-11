import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/downloads': 'http://localhost:3000',
      '/uploads': 'http://localhost:3000',
      '/assets': 'http://localhost:3000',
      '/health': 'http://localhost:3000',
      '/sitemap.xml': 'http://localhost:3000',
      '/sistema-laudo-ultrassom-veterinario': 'http://localhost:3000',
      '/modelo-laudo-ultrassom-veterinario': 'http://localhost:3000',
      '/software-ultrassonografista-volante': 'http://localhost:3000',
      '/relatorio-cirurgico-veterinario': 'http://localhost:3000',
      '/valores-referencia-ultrassom-veterinario': 'http://localhost:3000',
      '/sobre': 'http://localhost:3000',
      '/privacidade': 'http://localhost:3000',
      '/termos': 'http://localhost:3000'
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
