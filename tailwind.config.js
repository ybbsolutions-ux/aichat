/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bgMain: "var(--bg-main)",
        bgPanel: "var(--bg-panel)",
        bgHover: "var(--bg-hover)",

        borderLight: "var(--border-light)",

        textPrimary: "var(--text-primary)",
        textSecondary: "var(--text-secondary)",

        inputBg: "var(--input-bg)",
        inputBorder: "var(--input-border)",
      },

      maxWidth: {
        chat: "780px", // ChatGPT center width
      },

      boxShadow: {
        input:
          "0 0 0 1px var(--input-border), 0 4px 20px rgba(0,0,0,0.35)", // ChatGPT floating input shadow
      },

      borderRadius: {
        input: "24px",
        bubble: "12px",
      },
    },
  },
  plugins: [],
};
