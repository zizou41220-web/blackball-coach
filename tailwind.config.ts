import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        felt: {
          950: '#07140f',
          900: '#0b2219',
          800: '#0f3627',
          700: '#164d37',
          600: '#1e6b4c',
        },
        anthracite: {
          950: '#090c0b',
          900: '#101514',
          800: '#18201e',
          700: '#24302d',
        },
        cuegold: {
          400: '#f5cf65',
          500: '#e6b84c',
          600: '#c7952d',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px -6px rgba(230, 184, 76, 0.35)',
        table: 'inset 0 2px 24px rgba(0, 0, 0, 0.65), 0 18px 40px -20px rgba(0, 0, 0, 0.85)',
      },
    },
  },
  plugins: [],
};

export default config;
