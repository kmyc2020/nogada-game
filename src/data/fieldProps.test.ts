import { expect, it } from 'vitest';
import { fillFieldProps } from './fieldProps';
import { getGameData } from './index';
import { dropNotes, packGameData, unpackGameData } from './pack';

it('나무와 바위는 콘텐츠 묶음에서 빠지고, 마을 밖에 나설 때 그대로 채워진다', () => {
  const data = getGameData();
  const late = unpackGameData(packGameData(dropNotes(data)));
  expect(late.fields.fields.every((f) => f.props.length === 0)).toBe(true);
  fillFieldProps(late);
  expect(late.fields.fields.map((f) => f.props)).toEqual(data.fields.fields.map((f) => f.props));
  const { id, props } = data.fields.fields[0]!;
  expect(late.fieldById[id]!.props).toEqual(props);
});
