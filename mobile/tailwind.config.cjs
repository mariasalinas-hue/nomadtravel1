/** Tailwind de Nomad App (móvil). Independiente del tailwind.config.js del CRM. */
const path = require('node:path');
const root = path.resolve(__dirname, '..');

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{js,jsx,ts,tsx}'),
    // Componentes del CRM que se reutilizan tal cual en la app
    path.join(root, 'src/components/ui/**/*.{js,jsx}'),
    path.join(root, 'src/pages/AskCrm.jsx'),
    path.join(root, 'src/components/statistics/**/*.{js,jsx}'),
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Montserrat Variable"', 'Montserrat', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        serif: ['"Montserrat Variable"', 'Montserrat', 'sans-serif'],
      },
      colors: {
        nomad: {
          DEFAULT: '#2E442A',
          50: '#F3F6F2',
          100: '#E6ECE4',
          200: '#C9D6C5',
          300: '#A1B69B',
          400: '#6F8C68',
          500: '#4A6744',
          600: '#3A5535',
          700: '#2E442A',
          800: '#233420',
          900: '#172215',
        },
        ink: { DEFAULT: '#1A1C19', 2: '#5D635B', 3: '#9AA097' },
        line: '#E8EBE6',
        canvas: '#F7F8F6',
        gold: '#B8975A',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        xl: 'calc(var(--radius) + 4px)',
        '2xl': 'calc(var(--radius) + 8px)',
      },
      boxShadow: {
        card: '0 1px 2px rgba(23,34,21,0.04), 0 1px 1px rgba(23,34,21,0.03)',
        float: '0 8px 24px rgba(23,34,21,0.12), 0 2px 6px rgba(23,34,21,0.08)',
      },
      spacing: {
        'safe-t': 'env(safe-area-inset-top)',
        'safe-b': 'env(safe-area-inset-bottom)',
      },
      keyframes: {
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
      },
      animation: {
        'sheet-up': 'sheet-up 0.28s cubic-bezier(0.32,0.72,0,1)',
        'fade-in': 'fade-in 0.2s ease-out',
      },
    },
  },
  plugins: [require(path.join(root, 'node_modules/tailwindcss-animate'))],
};
