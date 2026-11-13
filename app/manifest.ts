import type { MetadataRoute } from "next";
import { APP_DESCRIPTION, APP_NAME } from "@/modules/brand";

// 폰 "홈 화면에 추가" 때 쓰이는 정보. 아이콘은 app/icon.svg 를 PNG 로 뽑은 것(배경 꽉 채움).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#efe7f3",
    theme_color: "#4a3c63",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
