# FEAT-044: 카카오 로그인 (앱)

Capacitor 앱에서 카카오 로그인을 시스템 브라우저로 열고, 딥링크로 앱에 돌아와 로그인을 마친다.

---

## Metadata

| Key | Value |
|-----|-------|
| Type | FEAT |
| Status | Todo |
| 우선순위 | P1 |
| Layer | Page / Lib / 네이티브 프로젝트 / Supabase 설정 |
| Related | FEAT-038, FEAT-039, FEAT-040, CAP-002 |

---

## Problem

- **현재 동작**: 앱 빌드에는 카카오 버튼이 없다(FEAT-038). 웹 로그인은 `<현재 주소>/login`으로 돌아오는데, 앱에는 외부 브라우저에서 돌아올 주소가 없다
- **기대 동작**: 앱에서도 카카오로 가입 · 로그인하고, 로그인 전 취향이 계정으로 합쳐진다
- **영향 범위**: 앱 빌드의 `/login`, `signInWithKakao`, `ios/` · `android/` 프로젝트, Supabase Redirect URLs. 웹 로그인은 그대로다

---

## Context

```
관련 파일:
- src/lib/store.tsx         signInWithKakao, onAuthStateChange(취향 병합)
- src/lib/supabase.ts       클라이언트 생성(기본 옵션 = implicit)
- src/app/login/page.tsx    APP_BUILD로 카카오 버튼 숨김, 로그인 후 /space 이동
- .gitignore                /ios/ · /android/ 제외
```

### 흐름

```
앱 [카카오 로그인]
  → 시스템 브라우저(@capacitor/browser) → 카카오 → Supabase 콜백
  → com.moodfit.app://login-callback?code=…
  → 앱이 appUrlOpen으로 받음 → 코드를 세션으로 교환 → 브라우저 닫기 → /space
```

### 네이티브 프로젝트

`ios/` · `android/`는 `npx cap add`로 다시 만들 수 있다는 이유로 git에서 빠져 있다(CAP-002). 딥링크 주소는 `Info.plist` · `AndroidManifest.xml`에 직접 적는 값이라 다시 만들면 사라진다.

---

## Scope

### 포함

1. `.gitignore` · `ios/` · `android/` — 네이티브 프로젝트를 생성해 커밋. 서명 키 · 빌드 산출물은 제외
2. `Info.plist` · `AndroidManifest.xml` — 딥링크 스킴 `com.moodfit.app` 등록
3. `package.json` — `@capacitor/app` 8.x 추가(최신 9.x는 `@capacitor/core` 9 이상 필요)
4. `src/lib/store.tsx` — 앱에서 `signInWithKakao`가 브라우저를 열고, 복귀 · 취소 · 실패까지 기다려 결과를 돌려준다
5. `src/app/login/page.tsx` — 앱에서 카카오 버튼 표시, 성공하면 `/space`로 이동
6. Supabase Redirect URLs에 `com.moodfit.app://login-callback` 추가 (서영 · 대시보드)

### 제외

- Apple 로그인 — iOS 심사 제출 전 별도 티켓
- 카카오 네이티브 SDK(카카오톡 앱으로 로그인) — RN 전환 때 검토
- 카카오 동의 화면 반복 — FEAT-040
- 앱에서 요청한 가입 확인 · 비밀번호 재설정 메일의 앱 복귀

---

## 화면

```
[/login 로그인 · 회원가입 모드 — 앱]
 (웹과 같은 배치)
 ──────── 또는 ────────
 [ 💬 카카오 로그인 ]     ← 누르면 시스템 브라우저가 앱 위에 열린다

성공: 브라우저가 닫히고 /space (첫 가입은 동의 화면 먼저, FEAT-039)
취소: 브라우저를 닫으면 로그인 화면 그대로, 안내 없음
실패: 로그인 버튼 위 안내 자리에 오류 문구(해요체)
```

---

## 결정

- RN 전환은 출시 뒤에 검토하고 앱 로그인은 Capacitor에 만든다
- 방식은 딥링크다. 토큰 교환 서버와 카카오 SDK 플러그인이 필요 없고, RN으로 옮겨도 로그인 흐름과 Supabase 설정을 이어 쓴다
- 복귀 주소에 토큰이 실리지 않게 PKCE를 쓴다. 카카오 로그인 전용 클라이언트에만 적용하고, 교환한 세션을 기존 클라이언트에 넘긴다. 앱 전체를 PKCE로 바꾸면 앱에서 요청한 재설정 메일을 웹 브라우저에서 열 때 검증값이 없어 실패한다
- 카카오 콘솔은 바꾸지 않는다. 카카오가 돌아가는 곳은 웹과 같은 Supabase 콜백이다

---

## Strategy

1. 네이티브 프로젝트 생성 · 커밋 대상 전환 · 딥링크 스킴 등록
2. 앱 카카오 로그인 — `@capacitor/app`, store 함수
3. 로그인 화면 버튼 · 이동
4. 시뮬레이터 · 실기기 검증

---

## Acceptance Criteria

- [ ] 앱에서 처음 쓰는 카카오 계정으로 가입하면 동의 화면을 거쳐 `/space`에 로그인 상태로 도착한다
- [ ] 웹에서 가입한 카카오 계정으로 앱에 로그인하면 같은 계정이다
- [ ] 로그인 전 앱에서 쌓은 취향이 계정으로 합쳐진다
- [ ] 브라우저를 닫아 취소하면 로그인 화면에서 다시 시도할 수 있다
- [ ] 앱을 껐다 켜도 로그인이 유지된다
- [ ] 웹 카카오 로그인이 전과 같이 동작한다
- [ ] 서명 키 · 비밀값이 커밋에 없다

---

## Verification

1. `npx tsc --noEmit` · `npm run build` · `npm run build:cap` (대기)
2. iOS 시뮬레이터: 가입 · 재로그인 · 취소 (대기)
3. Android 에뮬레이터: 가입 · 재로그인 · 취소 (대기)
4. 카카오톡이 깔린 실기기: 카카오톡으로 넘어갔다가 앱까지 돌아오는지 (대기)
5. 웹 카카오 로그인 회귀 (대기)

---

## Implementation Notes

(작업 후 작성)
