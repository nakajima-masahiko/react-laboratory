import { COLORS } from "./track";
export const VEHICLES = [
  { id: 'manta', color: COLORS.cyan, name: 'マンタ・レーサー', description: '翼状ボディと水滴型キャノピーの低いマシン。' },
  { id: 'prototype', color: COLORS.white, name: 'アビス・プロトタイプ', description: 'ロングノーズと二段ウイングの耐久レーサー。' },
  { id: 'shark', color: COLORS.blue, name: 'シャーク・インターセプター', description: '鋭いくさび形ノーズ、背びれと発光するエラ。' },
  { id: 'deepsea', color: COLORS.gold, name: 'ディープシー・マシン', description: '大径タイヤ、装甲キャビンと探査ライト。' },
  { id: 'neon', color: COLORS.pink, name: 'ネオン・カート', description: '開放式コックピットと露出サスペンション。' },
] as const;
export type VehicleId = typeof VEHICLES[number]['id'];
