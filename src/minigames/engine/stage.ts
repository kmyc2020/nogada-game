/**
 * 캔버스 스테이지: 논리 해상도(360×640) 고정 비율로 그리고, 화면에 맞춰 확대·축소한다.
 * devicePixelRatio는 최대 2까지만 써서 고해상도 폰에서도 그리기 부담을 줄인다.
 */
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, type Stage } from './types';

import { quality } from '../../gfx/quality';

export interface StageFit {
  /** 화면에 보이는 크기(CSS px) */
  cssWidth: number;
  cssHeight: number;
  /** 캔버스 버퍼 크기(장치 px) */
  pixelWidth: number;
  pixelHeight: number;
  /** 논리 px 1개 = 장치 px 몇 개 */
  scaleX: number;
  scaleY: number;
}

/** 자리(CSS px)에 비율을 지키며 가장 크게 맞춘다 (순수) */
export function fitStage(
  boxWidth: number,
  boxHeight: number,
  devicePixelRatio: number,
  opts: { width?: number; height?: number; maxDpr?: number } = {},
): StageFit {
  const width = opts.width ?? LOGICAL_WIDTH;
  const height = opts.height ?? LOGICAL_HEIGHT;
  const scale = Math.max(0, Math.min(boxWidth / width, boxHeight / height));
  const cssWidth = Math.max(1, Math.floor(width * scale));
  const cssHeight = Math.max(1, Math.floor(height * scale));
  const ratio = Math.min(Math.max(1, devicePixelRatio || 1), opts.maxDpr ?? 2);
  const pixelWidth = Math.max(1, Math.round(cssWidth * ratio));
  const pixelHeight = Math.max(1, Math.round(cssHeight * ratio));
  return {
    cssWidth,
    cssHeight,
    pixelWidth,
    pixelHeight,
    scaleX: pixelWidth / width,
    scaleY: pixelHeight / height,
  };
}

/** host 안에 캔버스를 만들고 host 크기를 따라간다 */
export function createStage(
  host: HTMLElement,
  opts: { width?: number; height?: number; maxDpr?: number } = {},
): Stage {
  const width = opts.width ?? LOGICAL_WIDTH;
  const height = opts.height ?? LOGICAL_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.className = 'stage__canvas';
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스 2D를 쓸 수 없습니다');

  let fit = fitStage(1, 1, 1, opts);
  const layout = () => {
    fit = fitStage(host.clientWidth, host.clientHeight, window.devicePixelRatio, {
      ...opts,
      maxDpr: (opts.maxDpr ?? 2) * quality.scale,
    });
    canvas.style.width = `${fit.cssWidth}px`;
    canvas.style.height = `${fit.cssHeight}px`;
    if (canvas.width !== fit.pixelWidth) canvas.width = fit.pixelWidth;
    if (canvas.height !== fit.pixelHeight) canvas.height = fit.pixelHeight;
  };
  layout();
  const observer = new ResizeObserver(layout);
  observer.observe(host);

  return {
    host,
    canvas,
    ctx,
    width,
    height,
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.width > 0 ? ((clientX - rect.left) / rect.width) * width : width / 2,
        y: rect.height > 0 ? ((clientY - rect.top) / rect.height) * height : height / 2,
      };
    },
    beginFrame() {
      ctx.setTransform(fit.scaleX, 0, 0, fit.scaleY, 0, 0);
    },
    destroy() {
      observer.disconnect();
      canvas.remove();
    },
  };
}
