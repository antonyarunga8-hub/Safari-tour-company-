/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        safari: {
          50: '#f4f7f2',
          100: '#e5ece0',
          200: '#cedbc4',
          300: '#abc19e',
          400: '#84a375',
          500: '#648754',
          600: '#4e6d40',
          700: '#3d5633',
          800: '#2d5016', // Primary Brand Green
          900: '#1b320d',
          950: '#0d1a06',
        },
        savanna: {
          50: '#fdf8f0',
          100: '#faeedb',
          200: '#f4dcba',
          300: '#ebc28e',
          400: '#dfa25e',
          500: '#d97706', // Primary Brand Amber/Gold
          600: '#b45309',
          700: '#92400e',
          800: '#78350f',
          900: '#451a03',
        }
      }
    },
  },
  plugins: [],
}
