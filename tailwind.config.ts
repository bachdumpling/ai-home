import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef8ff",
          100: "#d8edff",
          200: "#b8e0ff",
          300: "#84ceff",
          400: "#49b0ff",
          500: "#1f90ff",
          600: "#0d73f2",
          700: "#0d5dd2",
          800: "#134ea9",
          900: "#174584"
        }
      }
    }
  },
  plugins: []
};

export default config;
