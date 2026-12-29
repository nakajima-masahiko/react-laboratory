import type { BuildId, FaceId } from '../players';

export const BUILD_NAMES: Record<BuildId, string> = { standard: '標準', large: '大柄', slim: '細身', small: '小柄' };
export const faceName = (id: FaceId) => (id === 'origin' ? 'はじめの顔' : `顔 ${id.toUpperCase()}`);
