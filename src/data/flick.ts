import raw from './flick.json' with { type: 'json' };

export type SpaFoe = 'granpa' | 'kid';
export type SpaStone = 'flat' | 'bouncy';
export const flickData = raw as {
  region: string;
  gift: string;
  foes: readonly { id: SpaFoe; stone: SpaStone }[];
};
