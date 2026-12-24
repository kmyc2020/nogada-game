/**
 * 필드의 나무·바위(fields.json의 props). 마을 밖에 나설 때만 쓰므로 필드 묶음과 함께 받는다(M9-02).
 * 배포판에서는 `vite.config.ts`가 fields.json을 나무·바위만 추린 것으로 바꾸고, 콘텐츠 묶음에서는 비워 둔다.
 */
import type { FieldDef } from './schema';
import type { GameData } from './validate';
import raw from './fields.json';

/** 비어 있던 자리를 채운다. 같은 객체를 가리키는 '아이디로 찾기' 표에서도 바로 보인다 */
export function fillFieldProps(data: GameData): void {
  for (const f of data.fields.fields) {
    if (f.props.length > 0) continue;
    const from = raw.fields.find((x) => x.id === f.id);
    if (from) (f as { props: FieldDef['props'] }).props = from.props as FieldDef['props'];
  }
}
