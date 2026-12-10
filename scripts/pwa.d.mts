import type { Plugin } from 'vite';
export function pwa(environment: 'TEST' | 'PROD', layouts: { main: Record<string, string>; local: Record<string, string> }, schema: number): Plugin;
