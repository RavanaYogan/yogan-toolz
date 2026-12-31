import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { PUBLIC_TOOLS } from "@/lib/tools";

export const alt = "YOGAN-Toolz: free online PDF, image, video and audio tools";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The link preview card for every page that has no image of its own. */
export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "public/brand/yogan-toolz-wordmark.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg, #ffffff 0%, #f4f4f5 55%, #fde8e8 100%)",
          color: "#1c1c1f",
        }}
      >
        <img src={logoSrc} alt="" width={546} height={88} />
        <div style={{ marginTop: 24, fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>
          Free PDF tools online
        </div>
        <div style={{ marginTop: 28, fontSize: 36, color: "#52525b" }}>
          Compress, merge, split, edit and convert PDFs. Plus image and video tools.
        </div>
        <div style={{ marginTop: 44, display: "flex", gap: 18, fontSize: 26 }}>
          {[`${PUBLIC_TOOLS.length} tools`, "No watermark", "Private", "Free forever"].map((label) => (
            <div
              key={label}
              style={{
                padding: "10px 22px",
                borderRadius: 999,
                border: "2px solid #c62828",
                color: "#8e1b1f",
                background: "#ffffff",
                boxShadow: "4px 5px 0 #7f1d1d",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
