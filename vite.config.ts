import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// 화면은 client/ 아래에 있고, 빌드 결과는 client/dist에 나온다.
// 개발 서버는 /api 요청을 wrangler dev(8787번 포트)로 넘긴다.
export default defineConfig({
  root: "client",
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
  test: {
    // 테스트는 저장소 루트 기준으로 찾고 Node에서 돌린다.
    root: import.meta.dirname,
    environment: "node",
    include: [
      "shared/tests/**/*.test.ts",
      "server/tests/**/*.test.ts",
      "client/tests/**/*.test.ts",
    ],
  },
});
