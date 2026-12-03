// Small wording helpers shared by pages.
import { t } from '../i18n/index.ts';

export const shopCount = (n: number): string => (n === 1 ? t('count.shop') : t('count.shops', { n }));
export const hoodCount = (n: number): string => t('count.hoods', { n });
/** "A, B and C" */
export const joinAnd = (xs: string[]): string =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
