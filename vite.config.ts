import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ['@react-three/drei', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/utils/SkeletonUtils.js'] },
  server: {
    port: 5177,
    host: true,
  },
});
