export const levels = ['Auto', 'Low', 'Standard', 'High', 'Ultra'] as const;
export type Quality = (typeof levels)[number];
