// 웹판(dist/)을 그대로 담은 창 하나. 창 밖의 주소는 쓰던 브라우저로 연다.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("물빛나루 장돌뱅이")
                .inner_size(1280.0, 800.0)
                .min_inner_size(360.0, 480.0)
                .center()
                .on_navigation(|url| {
                    let outside = url.scheme() == "https" && url.host_str() == Some("github.com");
                    if outside {
                        let _ = open::that_detached(url.as_str());
                    }
                    !outside
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("창을 열지 못했습니다");
}
