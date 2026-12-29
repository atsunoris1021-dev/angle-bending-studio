import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "アングル加工スタジオ (MW-50)",
    short_name: "アングル加工",
    description:
      "油圧アングル加工機 MW-50 準拠。ロ形・コ形・L形の切断全長と90°Vノッチ位置をダイレクト図面入力で自動作図・階層フォルダ管理。",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1120",
    theme_color: "#2563eb",
    lang: "ja",
    icons: [
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
