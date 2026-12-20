import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `--mode profiling` swaps in the profiling build of react-dom, which keeps <Profiler> working in production.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: mode === 'profiling' ? { 'react-dom/client': 'react-dom/profiling' } : {},
  },
}));
