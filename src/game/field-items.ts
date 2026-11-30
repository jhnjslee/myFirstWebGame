export const fieldItems = {
  ration: { name: '선원의 식량', message: '체력 회복', color: 0xffa879 },
  compass: { name: '자석 나침반', message: '주변 보석과 코인을 끌어옵니다', color: 0x82e3f7 },
  powder: { name: '화약통', message: '주변 적에게 피해를 주고 밀어냅니다', color: 0xffbe76 },
} as const;

export type FieldItemId = keyof typeof fieldItems;
export const fieldItemIds = Object.keys(fieldItems) as FieldItemId[];
