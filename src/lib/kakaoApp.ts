import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import type { SupabaseClient } from "@supabase/supabase-js";

// AndroidManifest.xml · Info.plist · Supabase Redirect URLs와 같은 값이어야 한다
const CALLBACK = "com.moodfit.app://login-callback";

type AuthErr = { code?: string } | null;

let onReturn: ((url: string) => void) | null = null;
let listening = false;
let startedAt = 0;

// new URL()은 구형 WebView에서 커스텀 스킴의 host를 비워 두므로 문자열로 비교한다
const isCallback = (url: string) => url.startsWith(CALLBACK) && /^\/?($|[?#])/.test(url.slice(CALLBACK.length));

async function finish(url: string, main: SupabaseClient, pkce: SupabaseClient): Promise<AuthErr> {
  const params = new URLSearchParams(url.slice(CALLBACK.length).replace(/^\//, "").replace(/[?#]/g, "&"));
  const code = params.get("code");
  if (!code) {
    const err = params.get("error");
    return { code: err === "access_denied" ? err : params.get("error_code") || err || undefined };
  }
  const res = await pkce.auth.exchangeCodeForSession(code);
  if (res.error) return res.error;
  const { access_token, refresh_token } = res.data.session;
  return (await main.auth.setSession({ access_token, refresh_token })).error;
}

/**
 * 앱(네이티브)에서만, 시작 때 한 번 부른다. 듣는 곳이 없으면 플러그인이 주소를 보관했다가 다음 로그인 때 넘겨, 지난 주소로 끝나 버린다.
 * 기다리는 로그인이 없으면 도중에 앱이 꺼졌다 켜진 것으로 보고 이어서 마친다. 검증값이 없는 지난 주소는 교환에 실패해 버려진다.
 */
export function listenKakaoReturn(main: SupabaseClient, pkce: SupabaseClient): void {
  if (listening) return;
  listening = true;
  void App.addListener("appUrlOpen", ({ url }) => {
    if (!isCallback(url)) return;
    if (onReturn) onReturn(url);
    else finish(url, main, pkce).catch(() => {});
  });
}

/**
 * 앱 카카오 로그인 — 시스템 브라우저로 열고, 딥링크로 받은 코드를 세션으로 바꿔 main에 넘긴다.
 * 브라우저를 그냥 닫으면 끝나지 않는다(browserFinished는 로그인 성공 때도 와서 취소와 구분할 수 없다).
 * 다시 부르면 앞선 시도는 버려진다.
 */
export async function signInWithKakaoApp(main: SupabaseClient, pkce: SupabaseClient): Promise<AuthErr> {
  if (Date.now() - startedAt < 1500) return null; // 연달아 누르면 검증값이 덮어써진다
  startedAt = Date.now();
  try {
    const { data, error } = await pkce.auth.signInWithOAuth({
      provider: "kakao",
      options: { redirectTo: CALLBACK, skipBrowserRedirect: true },
    });
    if (error || !data.url) throw error ?? new Error("no url");
    const returned = new Promise<string>((resolve) => (onReturn = resolve));
    await Browser.open({ url: data.url });
    const url = await returned;
    onReturn = null;
    await Browser.close().catch(() => {});
    return await finish(url, main, pkce);
  } catch (e) {
    onReturn = null;
    startedAt = 0;
    return { code: (e as { code?: string }).code };
  }
}
