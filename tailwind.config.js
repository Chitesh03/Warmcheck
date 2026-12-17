import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, 'src/**/*.{js,jsx,ts,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--wc-canvas) / <alpha-value>)',
        surface: 'rgb(var(--wc-surface) / <alpha-value>)',
        'surface-alt': 'rgb(var(--wc-surface-alt) / <alpha-value>)',
        'surface-hover': 'rgb(var(--wc-surface-hover) / <alpha-value>)',
        edge: 'rgb(var(--wc-border) / <alpha-value>)',
        'edge-subtle': 'rgb(var(--wc-border-subtle) / <alpha-value>)',
        ink: 'rgb(var(--wc-ink) / <alpha-value>)',
        'ink-muted': 'rgb(var(--wc-ink-muted) / <alpha-value>)',
        'accent-text': 'rgb(var(--wc-accent-text) / <alpha-value>)',
        'sky-link': 'rgb(var(--wc-sky-text) / <alpha-value>)',
        night: {
          950: '#080D17',
          900: '#0D1524',
          800: '#141F33',
          700: '#1C2A44',
          600: '#2A3C5E',
        },
        porch: {
          300: '#FCD34D',
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
        },
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Atkinson Hyperlegible"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        porch: 'var(--wc-shadow-porch)',
        'porch-strong': '0 0 36px rgba(251, 191, 36, 0.35)',
      },
    },
  },
  plugins: [],
};
