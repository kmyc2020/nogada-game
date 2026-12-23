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

/**
 * 자리를 꽉 채우는 판의 논리 크기(순수). 세로로 긴 자리는 싸움터 아래에 단추가, 가로로 긴 자리는 옆에 단추가
 * 놓이므로 둘 가운데 더 크게 보이는 쪽을 고른다
 */
export function fluidSize(boxWidth: number, boxHeight: number): { width: number; height: number } {
  const w = Math.max(1, boxWidth);
  const h = Math.max(1, boxHeight);
  const scale = Math.max(
    Math.min(w / LOGICAL_WIDTH, h / LOGICAL_HEIGHT),
    Math.min(w / 700, h / 480),
  );
  return { width: w / scale, height: h / scale };
}

/** host 안에 캔버스를 만들고 host 크기를 따라간다. fluid면 논리 크기도 자리에 맞춰 바뀐다 */
export function createStage(
  host: HTMLElement,
  opts: { width?: number; height?: number; maxDpr?: number; fluid?: boolean } = {},
): Stage {
  let width = opts.width ?? LOGICAL_WIDTH;
  let height = opts.height ?? LOGICAL_HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.className = 'stage__canvas';
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스 2D를 쓸 수 없습니다');

  let fit = fitStage(1, 1, 1, opts);
  const layout = () => {
    if (opts.fluid) ({ width, height } = fluidSize(host.clientWidth, host.clientHeight));
    fit = fitStage(host.clientWidth, host.clientHeight, window.devicePixelRatio, {
      width,
      height,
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
    get width() {
      return width;
    },
    get height() {
      return height;
    },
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
