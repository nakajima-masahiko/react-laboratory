/** 画面に出す局面の説明と骨の寸法。時刻は model/pose.ts の動作と対応する */
export interface Phase {
  start: number;
  name: string;
  text: string;
  /** 論文に具体的な記述がなく、このモデルで補った局面 */
  assumed: boolean;
}

export const PHASES: Phase[] = [
  {
    start: -0.4,
    name: '立位',
    assumed: false,
    text: '翼の指を背側へ折りたたみ、指の付け根と足裏の4点で立つ。手は足より外側に着く。',
  },
  { start: 0, name: '沈み込み', assumed: false, text: '四肢を曲げて体を低くし、跳躍の準備をする。' },
  {
    start: 0.5,
    name: '後肢で押す',
    assumed: false,
    text: '後肢が先に伸び、体を前肢の上へ押し出す。棒高跳びのように前肢を支点に乗り越え、足が先に離れる。',
  },
  {
    start: 0.78,
    name: '前肢で跳ぶ',
    assumed: false,
    text: '飛翔筋につながる強大な前肢が一気に伸び、最後に手が地面を離れる。上昇の主力はこの局面。',
  },
  {
    start: 1,
    name: '翼を開く',
    assumed: true,
    text: '上昇の惰性で浮いている間に腕を外へ振り上げ、折りたたんだ翼指を前へ開いて膜を張る。',
  },
  {
    start: 1.26,
    name: '羽ばたき',
    assumed: true,
    text: '最初の打ち下ろしで揚力を得て上昇へ。後肢は後ろへ伸び、膜の後縁を支える。',
  },
];
export const FEET_OFF = PHASES[3].start;
export const HANDS_OFF = PHASES[4].start;

export type Source = 'measured' | 'scaled' | 'estimated';
export const SOURCE_LABEL: Record<Source, string> = {
  measured: '実測値',
  scaled: '近縁標本から比例換算',
  estimated: '本モデルの推定',
};
export const BONES: { name: string; mm: number; source: Source }[] = [
  { name: '頭骨', mm: 617, source: 'measured' },
  { name: '上腕骨', mm: 255, source: 'measured' },
  { name: '尺骨', mm: 390, source: 'measured' },
  { name: '手根骨', mm: 42, source: 'scaled' },
  { name: '第4中手骨', mm: 256, source: 'measured' },
  { name: '翼指 第1指骨', mm: 554, source: 'scaled' },
  { name: '翼指 第2指骨', mm: 482, source: 'scaled' },
  { name: '翼指 第3指骨', mm: 375, source: 'scaled' },
  { name: '翼指 第4指骨', mm: 238, source: 'scaled' },
  { name: '大腿骨', mm: 234, source: 'measured' },
  { name: '脛骨', mm: 286, source: 'scaled' },
  { name: '肩〜股関節', mm: 360, source: 'estimated' },
  { name: '首', mm: 520, source: 'estimated' },
];

export const REFERENCES: { lead: string; title: string; url: string; tail: string }[] = [
  {
    lead: 'Habib (2008) ',
    title: 'Comparative evidence for quadrupedal launch in pterosaurs',
    url: 'https://epub.ub.uni-muenchen.de/12011/',
    tail: '. Zitteliana B28',
  },
  {
    lead: 'Witton & Habib (2010) ',
    title: 'On the size and flight diversity of giant pterosaurs',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2981443',
    tail: '. PLoS ONE 5',
  },
  {
    lead: 'Elgin, Hone & Frey (2011) ',
    title: 'The extent of the pterosaur flight membrane',
    url: 'https://doi.org/10.4202/app.2009.0145',
    tail: '. Acta Palaeontol. Pol. 56',
  },
  {
    lead: 'Griffin et al. (2024) ',
    title: 'Modelling take-off moment arms in an ornithocheiraean pterosaur',
    url: 'https://doi.org/10.7717/peerj.17678',
    tail: '. PeerJ 12',
  },
  {
    lead: '前肢の寸法表: ',
    title: 'Acta Palaeontol. Pol. 71 (2026)',
    url: 'https://www.app.pan.pl/archive/published/app71/app013442026.html',
    tail: '（原記載 Kellner & Tomida 2000）',
  },
  {
    lead: '後肢の寸法表: ',
    title: 'Acta Palaeontol. Pol. 57 (2012)',
    url: 'https://www.app.pan.pl/archive/published/app57/app20100079.pdf',
    tail: '',
  },
];
