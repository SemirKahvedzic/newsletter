import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * Roarington `orange-black` design system.
 *
 * Colour values live in app/globals.css as space-separated RGB triples and are
 * consumed here through `rgb(var(--token) / <alpha-value>)`, matching how the
 * main Roarington app declares them. That keeps opacity modifiers working
 * (`bg-card/65`, `border-border/20`) and lets the token block be re-synced from
 * the design system without touching this file.
 */
const rgb = (token: string) => `rgb(var(${token}) / <alpha-value>)`;

const config: Config = {
  // Retained so the handful of remaining `dark:` utilities still resolve; the
  // app is locked to dark via a static class on <html> in app/layout.tsx.
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./emails/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
        border: rgb("--border"),
        input: rgb("--input"),
        ring: rgb("--ring"),
        background: rgb("--background"),
        foreground: rgb("--foreground"),
        primary: {
          DEFAULT: rgb("--primary"),
          foreground: rgb("--primary-foreground"),
        },
        secondary: {
          DEFAULT: rgb("--secondary"),
          foreground: rgb("--secondary-foreground"),
        },
        destructive: {
          DEFAULT: rgb("--destructive"),
          foreground: rgb("--destructive-foreground"),
        },
        muted: {
          DEFAULT: rgb("--muted"),
          foreground: rgb("--muted-foreground"),
        },
        // shadcn's `accent` is a neutral *hover surface*, not the brand colour.
        // Roarington's orange is `brand` below — keeping them separate stops
        // every dropdown hover turning orange.
        accent: {
          DEFAULT: rgb("--accent"),
          foreground: rgb("--accent-foreground"),
        },
        popover: {
          DEFAULT: rgb("--popover"),
          foreground: rgb("--popover-foreground"),
        },
        card: {
          DEFAULT: rgb("--card"),
          foreground: rgb("--card-foreground"),
        },

        // Roarington brand accent — #FF6900
        brand: {
          DEFAULT: rgb("--accent-brand"),
          hover: rgb("--accent-brand-hover"),
        },

        // Neutral ramp
        gray: {
          50: rgb("--gray-50"),
          100: rgb("--gray-100"),
          200: rgb("--gray-200"),
          300: rgb("--gray-300"),
          400: rgb("--gray-400"),
          500: rgb("--gray-500"),
          600: rgb("--gray-600"),
          700: rgb("--gray-700"),
          800: rgb("--gray-800"),
          900: rgb("--gray-900"),
        },

        // Semantic ramps. Use the 400 step for text on the dark ground and the
        // 500/600 step at low alpha for fills.
        success: {
          300: rgb("--success-300"),
          400: rgb("--success-400"),
          500: rgb("--success-500"),
          600: rgb("--success-600"),
          DEFAULT: rgb("--success-500"),
        },
        warning: {
          300: rgb("--warning-300"),
          400: rgb("--warning-400"),
          500: rgb("--warning-500"),
          600: rgb("--warning-600"),
          DEFAULT: rgb("--warning-500"),
        },
        danger: {
          300: rgb("--danger-300"),
          400: rgb("--danger-400"),
          500: rgb("--danger-500"),
          600: rgb("--danger-600"),
          DEFAULT: rgb("--danger-500"),
        },
        info: {
          300: rgb("--info-300"),
          400: rgb("--info-400"),
          500: rgb("--info-500"),
          600: rgb("--info-600"),
          DEFAULT: rgb("--info-500"),
        },
      },
      borderColor: {
        edge: "var(--edge)",
        "edge-strong": "var(--edge-strong)",
        "edge-soft": "var(--edge-soft)",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Arial", "ui-sans-serif", "system-ui"],
        // Native platform UI stack for the social previews. Mirrors how
        // LinkedIn/Instagram/Facebook actually render (Segoe UI on Windows,
        // San Francisco on macOS) and draws a properly curly apostrophe ’,
        // which the UI face renders almost vertical at small sizes.
        social: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
      },
      fontWeight: {
        // Roarington's control weights — --button-text-weight / --button-ghost-text-weight
        button: "550",
        ghost: "650",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        card: "var(--elevation-card)",
      },
      maxWidth: {
        narrow: "var(--container-narrow)",
        default: "var(--container-default)",
        wide: "var(--container-wide)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
