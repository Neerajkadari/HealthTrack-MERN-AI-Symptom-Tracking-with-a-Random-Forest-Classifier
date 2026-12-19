/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 50: "#f1f5fa", 100: "#dde6f1", 200: "#b9cadf", 300: "#8aa5c6", 400: "#5a7fab", 500: "#3a6190", 600: "#2b4a74", 700: "#1f3a5e", 800: "#162c49", 900: "#0f2138", 950: "#0a1627" },
        teal: { 50: "#effcf9", 100: "#d3f7ef", 200: "#a8ede0", 300: "#72dccb", 400: "#3fc3b3", 500: "#1fa89a", 600: "#14877e", 700: "#146b65", 800: "#15554f", 900: "#154743" },
      },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(15,33,56,.05), 0 4px 14px rgba(15,33,56,.06)" },
    },
  },
  plugins: [],
};
