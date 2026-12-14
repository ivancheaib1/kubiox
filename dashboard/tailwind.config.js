/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Archivo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Archivo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      },
      colors: {
        // Paleta editorial estilo base44: tinta casi negra, papel crema, naranja, azul cobalto.
        ink: { DEFAULT: '#1a1a1a', soft: '#57544d' },
        paper: { DEFAULT: '#f7f6f2', warm: '#ebe8e1' },
        cobalt: { DEFAULT: '#2e3df5', 600: '#2330cf' },
        brand: {
          50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc',
          400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca',
          800: '#3730a3', 900: '#312e81'
        },
        accent: { 50: '#fff3ec', 100: '#ffe0cf', 400: '#fb7f45', 500: '#f15b28', 600: '#d94a1c' }
      }
    }
  },
  plugins: []
}
