import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #2563eb 0%, #0f172a 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            width: 240,
            height: 240,
            borderLeft: "48px solid #ffffff",
            borderBottom: "48px solid #ffffff",
            borderRadius: "10px",
            display: "flex",
          }}
        />
        <div
          style={{
            marginTop: 34,
            fontSize: 64,
            fontWeight: 900,
            letterSpacing: "0.1em",
            color: "#bfdbfe",
          }}
        >
          MW-50
        </div>
      </div>
    ),
    { ...size }
  );
}
