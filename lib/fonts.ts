import localFont from "next/font/local";

/* Katagami Sans and Mono, SIL Open Font License 1.1 (src/redline/site/fonts/OFL.txt). */
export const sans = localFont({
  src: [
    { path: "../src/redline/site/fonts/KatagamiSans.woff2", weight: "100 900", style: "normal" },
    { path: "../src/redline/site/fonts/KatagamiSans-Italic.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-sans",
  display: "swap",
});

export const mono = localFont({
  src: "../src/redline/site/fonts/KatagamiMono.woff2",
  weight: "100 900",
  variable: "--font-mono",
  display: "swap",
});
