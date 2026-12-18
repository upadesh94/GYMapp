import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        pulse: {
          bg: '#0B0B0F',
          card: '#16171E',
          surface: '#1D1E26',
          pink: '#FF416C',
          coral: '#FF5E62',
          orange: '#FF8C42',
        },
      },
    },
  },
  plugins: [],
};

export default config;
