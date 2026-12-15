import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import type { SupabaseClient } from "@supabase/supabase-js";

// AndroidManifest.xml · Info.plist · Supabase Redirect URLs와 같은 값이어야 한다
const CALLBACK = "com.moodfit.app://login-callback";

type AuthErr = { code?: string } | null;

let onReturn: ((url: string) => void) | null = null;

// 앱 시작부터 듣는다. 듣는 곳이 없으면 플러그인이 주소를 보관했다가 다음 로그인 때 넘겨, 지난 주소로 끝나 버린다.
if (Capacitor.isNativePlatform()) {
  void App.addListener("appUrlOpen", ({ url }) => {
    if (url.startsWith(CALLBACK)) onReturn?.(url);
  });
}

/**
 * 앱 카카오 로그인 — 시스템 브라우저로 열고, 딥링크로 받은 코드를 세션으로 바꿔 main에 넘긴다.
 * 브라우저를 그냥 닫으면 끝나지 않는다(browserFinished는 로그인 성공 때도 와서 취소와 구분할 수 없다).
 * 다시 부르면 앞선 시도는 버려진다.
 */
export async function signInWithKakaoApp(main: SupabaseClient, pkce: SupabaseClient): Promise<AuthErr> {
  const { data, error } = await pkce.auth.signInWithOAuth({
    provider: "kakao",
    options: { redirectTo: CALLBACK, skipBrowserRedirect: true },
  });
  if (error || !data.url) return error ?? {};

  const returned = new Promise<string>((resolve) => (onReturn = resolve));
  try {
    await Browser.open({ url: data.url });
  } catch {
    onReturn = null;
    return {};
  }
  const url = new URL(await returned);
  onReturn = null;
  await Browser.close().catch(() => {});

  const params = new URLSearchParams(url.search + "&" + url.hash.slice(1));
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
