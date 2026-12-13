/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f0fdf4',
          100: '#dcfce7',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        brand: {
          yellow: '#f59e0b',
          blue: '#2563eb',
          dark: '#0f172a',
          card: '#ffffff',
          bg: '#f8fafc'
        }
      },
      fontFamily: {
        sans: ['Noto Sans Kannada', 'Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

