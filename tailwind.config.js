/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#DC2626', hover: '#B91C1C', soft: '#FEF2F2' },
        ink: { DEFAULT: '#171717', muted: '#737373' },
        line: '#E5E7EB',
        canvas: '#F5F6F8',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { lg: '10px' },
    },
  },
  plugins: [],
}
