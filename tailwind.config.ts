import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './app/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        loyalio: {
          blue: '#2563eb',
          blueDark: '#1d4ed8',
          slate: '#f5f7fb'
        }
      },
      boxShadow: {
        card: '0 10px 30px rgba(15, 23, 42, 0.1)'
      }
    }
  },
  plugins: []
};

export default config;
