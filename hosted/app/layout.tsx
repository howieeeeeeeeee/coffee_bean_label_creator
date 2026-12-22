import type { Metadata, Viewport } from "next"

export const metadata: Metadata = {
  title: "Cafe 59 Beans · 咖啡豆庫",
  description: "管理咖啡豆、製作每月豆單與列印標籤。",
  icons: { icon: "/favicon.svg" },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit:"cover", themeColor:"#faf9f6" }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW">
      <head><link rel="stylesheet" href="/static/css/style.css" /></head>
      <body>{children}</body>
    </html>
  )
}
