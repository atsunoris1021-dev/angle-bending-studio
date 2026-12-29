import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "アングル加工スタジオ | MW-50 全長・ノッチ位置 自動作図ツール",
  description:
    "油圧アングル加工機（マルチワーカー MW-50）の計算式をもとに、ロ形・コ形・L形の全長寸法と90°Vノッチ位置をダイレクト図面入力で自動計算・階層フォルダ管理するWebツール。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased overflow-hidden">{children}</body>
    </html>
  );
}
