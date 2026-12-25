# 내려받는 판 (M9-31)

웹판(`dist/`)을 그대로 싸서 안드로이드 APK와 윈도우 프로그램으로 만든다. 놀이의 코드는 여기 없다.

- `android/` 화면 하나짜리 WebView 앱. Gradle 없이 `android/build.sh`가 SDK 도구로 바로 만든다
- `pc/` Tauri 껍데기. 설치 없이 여는 exe 하나
- `.github/workflows/release.yml` 배포(Pages)가 끝난 새 버전을 GitHub Releases에 올린다. `app/`을 고쳐 세션 브랜치에 올리면 만들고 켜 보기만 한다

지킬 것
- **앱 ID(`kr.nogada.game`)와 여는 주소(`appassets.androidplatform.net`, `tauri.localhost`)를 바꾸지 않는다.** 바꾸면 하던 저장이 안 보인다
- `android/signing.p12`는 **공개된 열쇠**다. 덮어 설치하려면 늘 같은 열쇠여야 해서 넣어 두었다. '누가 만들었는지'를 보증하지 않으니 APK는 이 저장소의 Releases에서만 받는다. 이 열쇠를 다른 데 쓰지 않는다
