/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        krea: {
          accent: 'var(--krea-accent)',
          'accent-dark': 'var(--krea-accent-dark)',
          'accent-soft': 'var(--krea-accent-soft)',
          hueso: 'var(--krea-hueso)',
          crema: 'var(--krea-crema)',
          'crema-2': 'var(--krea-crema-2)',
          tinta: 'var(--krea-tinta)',
          suave: 'var(--krea-suave)',
          'light-bg': 'var(--krea-light-bg)',
          'light-surface': 'var(--krea-light-surface)',
          'dark-bg': 'var(--krea-dark-bg)',
          'dark-surface': 'var(--krea-dark-surface)',
          'dark-card': 'var(--krea-dark-card)',
          'dark-border': 'var(--krea-dark-border)',
          'dark-muted': 'var(--krea-dark-muted)',
        },
      },
      fontFamily: {
        sans: ['"Helvetica Neue"', '"Inter"', '"KreaHelvetica"', 'Helvetica', 'Arial', 'sans-serif'],
        display: ['"Helvetica Neue"', '"Inter"', '"KreaHelvetica"', 'Helvetica', 'Arial', 'sans-serif'],
      },
      letterSpacing: {
        editorial: '-0.035em',
        tightish: '-0.02em',
      },
      boxShadow: {
        contact: '0 18px 40px -14px rgba(14, 14, 14, 0.12), 0 4px 12px -4px rgba(14, 14, 14, 0.05)',
        'contact-lg': '0 28px 56px -16px rgba(14, 14, 14, 0.16), 0 8px 18px -6px rgba(14, 14, 14, 0.06)',
        'dark-glow': '0 20px 50px -16px rgba(216, 82, 46, 0.22)',
      },
    },
  },
  plugins: [],
};
