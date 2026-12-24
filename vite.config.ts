import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devApi } from './dev/server.ts';

export default defineConfig({ plugins: [react(), devApi()] });
