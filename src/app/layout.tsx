import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SyncDay — 흩어진 일정을 한눈에",
  description: "카카오톡, Gmail, Slack 일정을 모아 충돌을 보여주고 조율을 돕습니다.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="ko"><body>{children}</body></html>);
}
