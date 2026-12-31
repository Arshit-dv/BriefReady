/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F9F7F2",
        sheet: "#FFFFFF",
        well: "#F1EDE4",
        rule: "#DDD7CB",
        "rule-strong": "#C7BFAF",
        ink: {
          DEFAULT: "#151412",
          soft: "#4E4B44",
          muted: "#7B766C",
        },
        confirmed: {
          ink: "#195A3F",
          bg: "#ECF4F0",
          border: "#B8D7C8",
          mark: "#CBE6D8",
        },
        unclear: {
          ink: "#8A530B",
          bg: "#FDF5E6",
          border: "#E7CEA0",
          mark: "#F5DEB0",
        },
        missing: {
          ink: "#8B2332",
          bg: "#FBF0F1",
          border: "#E4B6BD",
          mark: "#F3CFD4",
        },
      },
      fontFamily: {
        serif: ['"Instrument Serif"', "Georgia", "Cambria", "serif"],
        sans: ['"DM Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        folio: "0 1px 0 rgba(21,20,18,0.04), 0 12px 32px -18px rgba(21,20,18,0.12)",
      },
    },
  },
  plugins: [],
};
