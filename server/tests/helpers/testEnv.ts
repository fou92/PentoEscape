import { getPlatformProxy } from "wrangler";

// 테스트에서 쓸 로컬 D1을 얻는다.
// wrangler의 getPlatformProxy는 wrangler.jsonc의 바인딩(env.DB)을 Node 안에서 흉내 낸다.
// persist: false라서 DB는 메모리에만 있고, 개발용 로컬 DB(.wrangler/)를 건드리지 않는다.
export async function createTestEnv(): Promise<{ env: Env; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy<Env>({ persist: false });
  return { env: proxy.env, dispose: proxy.dispose };
}
