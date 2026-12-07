// Worker의 진입점. 지금은 뼈대라서 모든 요청에 404를 돌려준다.
export default {
  async fetch(_request: Request, _env: Env): Promise<Response> {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "없는 경로입니다." } },
      { status: 404 },
    );
  },
};
