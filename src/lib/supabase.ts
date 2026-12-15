import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase 클라이언트 (선택적).
 * v1 MVP는 로컬 시드(lib/moods.ts, lib/products.ts)로 동작한다.
 * 환경변수가 설정되면 이 클라이언트로 데이터 소스를 교체한다 (schema.sql 참고).
 */
let cached: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null; // 미설정 → 로컬 시드 사용
  if (!cached)
    cached = createClient(url, key);
  return cached;
}

let pkceCached: SupabaseClient | null = null;

// 로그인 도중 앱이 꺼져도 이어가도록 검증값만 기기에 둔다. 세션은 getSupabase() 쪽에만 저장한다.
const isVerifier = (key: string) => key.endsWith("-code-verifier");
const verifierStorage = {
  getItem: (key: string) => (isVerifier(key) ? localStorage.getItem(key) : null),
  setItem: (key: string, value: string) => {
    if (isVerifier(key)) localStorage.setItem(key, value);
  },
  removeItem: (key: string) => localStorage.removeItem(key),
};

/** 앱 카카오 로그인 전용. 앱 전체를 PKCE로 바꾸면 재설정 메일을 다른 브라우저에서 열 때 실패한다. */
export function getPkceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!pkceCached)
    pkceCached = createClient(url, key, {
      auth: {
        flowType: "pkce",
        storageKey: "mood.kakaoPkce",
        storage: verifierStorage,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  return pkceCached;
}

export const isSupabaseEnabled = () =>
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
