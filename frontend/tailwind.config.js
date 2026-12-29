/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brandyellow: '#FDD103',
        lightyellow: '#FFF2B8',
        canvas: '#FFFCF4',
        sectext: '#766D60',
        revborder: '#EEE6D6',
        successgreen: '#16834A',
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
        soft: '0 12px 36px -14px rgba(56, 37, 29, 0.16), 0 4px 12px -6px rgba(91, 70, 50, 0.08)',
        card: '0 6px 22px -10px rgba(56, 37, 29, 0.12), 0 1px 3px rgba(56, 37, 29, 0.05)',
        pill: '0 16px 38px -12px rgba(56, 37, 29, 0.24), 0 4px 14px -4px rgba(91, 70, 50, 0.12)',
        yellowglow: '0 10px 24px -10px rgba(253, 209, 3, 0.65)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.38s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
