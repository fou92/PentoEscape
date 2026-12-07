// Worker의 진입점. /api/* 요청만 여기로 온다(나머지는 정적 파일이 바로 답한다. wrangler.jsonc 참고).

import { handle } from "./handler.ts";

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  },
};
