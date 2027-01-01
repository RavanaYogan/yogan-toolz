import { Anek_Latin, Shrikhand } from "next/font/google";

/** Homepage headlines: fat, slanted letters in the style of Indian hand-painted signs. */
export const headlineFont = Shrikhand({ subsets: ["latin"], weight: "400", display: "swap" });

/** Homepage reading text, from the Anek family for Indian scripts. */
export const readingFont = Anek_Latin({ subsets: ["latin"], display: "swap" });
