import { Fraunces } from "next/font/google";

/** The YOGAN-Toolz wordmark face: Fraunces at display size, soft and a little wonky. */
export const brandFont = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  variable: "--font-brand",
  display: "swap",
});
