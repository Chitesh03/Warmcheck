/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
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
        porch: '0 0 28px rgba(245, 158, 11, 0.22)',
        'porch-strong': '0 0 36px rgba(251, 191, 36, 0.35)',
      },
    },
  },
  plugins: [],
};
