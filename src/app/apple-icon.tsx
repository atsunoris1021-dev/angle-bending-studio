import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
          background: "linear-gradient(145deg, #1d4ed8 0%, #0f172a 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            width: 88,
            height: 88,
            borderLeft: "18px solid #ffffff",
            borderBottom: "18px solid #ffffff",
            borderRadius: "4px",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "flex-end",
            paddingBottom: 8,
            paddingRight: 2,
          }}
        >
          <div
            style={{
              width: 20,
              height: 20,
              borderRadius: 999,
              background: "#ef4444",
              marginBottom: -26,
              marginRight: 52,
            }}
          />
        </div>
        <div
          style={{
            marginTop: 14,
            fontSize: 22,
            fontWeight: 900,
            letterSpacing: "0.08em",
            color: "#93c5fd",
          }}
        >
          MW-50
        </div>
      </div>
    ),
    { ...size }
  );
}
