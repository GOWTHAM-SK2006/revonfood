/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FFF9F0',
        cardlight: '#FFFDF9',
        mocha: '#5B4632',
        champagne: '#F4D9A0',
        amberbrand: '#C8792C',
        chocolate: '#38251D',
        softborder: '#E9DDCC',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(91, 70, 50, 0.14)',
        card: '0 4px 18px -6px rgba(56, 37, 29, 0.10)',
      },
    },
  },
  plugins: [],
};

