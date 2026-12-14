/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      colors: {
        // Karunadu brand – from the logo (orange #F15A24 + charcoal road)
        brand: {
          50: '#FEF3EE', 100: '#FDE3D6', 200: '#FBC3AB', 300: '#F89B76', 400: '#F5733F',
          500: '#F15A24', 600: '#E2430F', 700: '#BB320E', 800: '#952A13', 900: '#782613', 950: '#411007',
        },
        ink: { DEFAULT: '#2B2B2B', light: '#4A4A4A' },
        primary: { DEFAULT: '#E2430F', foreground: '#ffffff' },
      },
    },
  },
  plugins: [],
};
