export interface BuildInfo {
  version: string;
  sha: string;
  builtAt: string;
}

export const buildInfo: BuildInfo = {
  version: __APP_VERSION__,
  sha: __BUILD_SHA__,
  builtAt: __BUILD_TIME__,
};

/** 설정 화면 등에 보여 줄 한 줄 표기. 예) "v0.0.0 · 3530067 · 2026. 12. 14. 21:03" */
export function formatBuildInfo(info: BuildInfo): string {
  const date = new Date(info.builtAt);
  const when = Number.isNaN(date.getTime())
    ? info.builtAt
    : date.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short', hour12: false });
  return `v${info.version} · ${info.sha} · ${when}`;
}
