import { lazy } from 'react';

export interface ExperimentEntry {
  id: string;
  title: string;
  description: string;
  component: React.LazyExoticComponent<React.ComponentType>;
}

export const experiments: ExperimentEntry[] = [
  {id:"railway-world",title:"RAILWAY WORLD ── 汐見線の朝",description:"海沿いの複線で普通と快速を追い、15分の遅れを運行整理で比べる3D鉄道シミュレーター",component:lazy(()=>import("./railway-world"))},
  {
    id: 'western-race',
    title: 'Sunset Derby（サンセットダービー）— 8頭で競う800m',
    description: '西部開拓時代の直線競馬ゲーム。騎手6人と馬8頭から組を選び、荒野から見物人の並ぶ町の大通りまでの800mを8頭で競う。路面と前の馬の後ろを使い、進路と体力の配分で勝負する。号砲、判定人の発表、リプレイ、1頭での練習、走りの観察に加え、厩舎で馬にブラシをかけたりなでたりして、しぐさから気持ちを読む時間もある。タッチ・キーボード対応',
    component: lazy(() => import('./western-race')),
  },
  {
    id: 'real-tennis',
    title: 'REAL TENNIS — フォーム再現3Dテニス',
    description: '関節の可動域と筋肉の働きの考え方から手作りしたフォームで打つ3Dテニス。フォーム研究モード、自分の動画からのフォーム取り込み、PC・タッチ操作対応',
    component: lazy(() => import('./real-tennis')),
  },
  {
    id: 'dog-chase-park',
    title: 'イヌを追いかける公園 — 歩行分析3D',
    description: '白の宿のコンシェルジュが笑顔でイヌを追いかける3D公園。歩行分析にもとづく歩き・小走り、関節を持つイヌの歩様切替、群れで飛ぶスズメ、骨格表示',
    component: lazy(() => import('./dog-chase-park')),
  },
  {
    id: 'white-descent',
    title: 'WHITE DESCENT — 白銀の滑降',
    description: '雪山を滑り降りる3Dスキー。タイムを競う通常6コース、スイスや日本など5か国の景色をめぐる「世界の山めぐり」、動物や仕掛けが待つ裏6コース。キーボード・タッチ操作対応',
    component: lazy(() => import('./white-descent')),
  },
  {
    id: 'fx-screen-switch-lab',
    title: 'FX Screen Switch — 画面切替ラボ',
    description: 'メイン＋子画面3つをiframeで保持して滑らかに切替。EChartsのリアルタイムFX模擬レート、通貨・時間足・表示本数の変更と画面間連携を体験',
    component: lazy(() => import('./fx-screen-switch-lab')),
  },
  {
    id: 'html-in-canvas-lab',
    title: 'HTML in Canvas Lab',
    description: 'HTMLをCanvasに直接描画。EChartsのリアルタイムチャート、回転する入力カード、粒子とHTMLの前後合成を比較する3つの実験',
    component: lazy(() => import('./html-in-canvas-lab')),
  },
  {
    id: 'kart-rush',
    title: 'ABYSS RUSH — 海底グランプリ',
    description: '透明な海中トンネルを6台で駆け抜ける3Dカートレース。AI対戦・ドリフト・アイテム・タッチ操作対応',
    component: lazy(() => import('./kart-rush')),
  },
  {
    id: 'sea-turtle',
    title: '蒼海を旅するアオウミガメ',
    description: '水中を泳ぐウミガメを自由観察・追跡・接近観察。光の揺らぎ、海草、魚群と過ごす静かな3D体験',
    component: lazy(() => import('./sea-turtle')),
  },
  {
    id: 'aquarium-walk',
    title: 'UMI / MEGURI — 日本の海をめぐる',
    description: '日本各地の水族館に着想を得た六つの企画展示。ジンベエザメ、銀色の魚群、海月の光を、自由に歩いてめぐる3D水族館',
    component: lazy(() => import('./aquarium-walk')),
  },
  {
    id: 'skytree-visualizer',
    title: 'Tokyo Skytree — 634m Visualizer',
    description: 'three.jsで実寸比・三角形から円形へ移る塔体・鉄骨トラス・展望施設・昼夜照明を再現する3D実験',
    component: lazy(() => import('./skytree-visualizer')),
  },
  {
    id: 'shiro-yado',
    title: '白の宿 — 3Dホテル案内',
    description: '小さな3階建てホテルのチェックイン後案内。宴会場・浴場・トイレ・客室を軽量3Dで案内する実験',
    component: lazy(() => import('./shiro-yado')),
  },
  {
    id: 'aquarium-ux',
    title: 'Aquarium UX — 静かな生命世界',
    description: 'PixiJS・Boids・スクロール深度で、水面から深海までを観察する没入型水族館UX実験',
    component: lazy(() => import('./aquarium-ux')),
  },
  {
    id: 'pterosaur-launch',
    title: '翼竜の離陸 — 四肢跳躍の3D再現',
    description:
      '翼幅約5mの翼竜アンハングエラが、四肢で跳んで飛び立つ動きを論文と標本の寸法から再現。スロー再生、視点の回転、骨格の透視に対応し、根拠と仮定を分けて示す',
    component: lazy(() => import('./pterosaur-launch')),
  },
  {
    id: 'counter',
    title: 'カウンター',
    description: 'useStateの基本的な使い方を確認するシンプルなカウンター',
    component: lazy(() => import('./counter')),
  },
  {
    id: 'daypicker-laboratory',
    title: 'Date Picker Laboratory',
    description: 'ネイティブ date input で単一・複数・期間の日付取得を試す実験室',
    component: lazy(() => import('./daypicker-laboratory')),
  },
  {
    id: 'sortable-dialog-lab',
    title: 'Sortable Dialog Lab',
    description: 'Radix UI Dialog 内でハンドルをドラッグして項目順を並び替え、リセットできる実験',
    component: lazy(() => import('./sortable-dialog-lab')),
  },
  {
    id: 'dialog-laboratory',
    title: 'Dialog Laboratory',
    description: '各種ダイアログの開閉・確認パターンを試す実験室',
    component: lazy(() => import('./dialog-laboratory')),
  },
  {
    id: 'paginated-list-laboratory',
    title: 'Paginated List Laboratory',
    description: '固定サイズ・ページサイズ切り替え・検索＆ソート付きのページング一覧表を試す実験室',
    component: lazy(() => import('./paginated-list-laboratory')),
  },
  {
    id: 'toggle-shape-drawing',
    title: 'Toggle Shape Drawing',
    description: 'Radix UI Toggle Group で丸・三角・四角を選んでキャンバスに描画する実験',
    component: lazy(() => import('./toggle-shape-drawing')),
  },
  {
    id: 'fx-chart-lab',
    title: 'FX Chart Lab',
    description: 'Recharts で FX ダミーデータをローソク足 / ライン切り替え、3カラーテーマ対応で描画する実験',
    component: lazy(() => import('./fx-chart-lab')),
  },
  {
    id: 'candle-core-lab',
    title: 'CandleCore Lab',
    description:
      'candle-core（Canvas / TypeScript）で大規模データ（5k〜1M）・高頻度 tick・FPS監視を試す高速チャート実験。Scenario H で 50k + 60tps ストレスを一発起動',
    component: lazy(() => import('./candle-core-lab')),
  },
  {
    id: 'timer-progress-toast',
    title: 'Timer Progress Toast',
    description: 'Radix UI Progress でプログレスバー付きタイマーを表示し、終了を Toast で通知する実験',
    component: lazy(() => import('./timer-progress-toast')),
  },
  {
    id: 'toast-notifications',
    title: 'Toast Notifications',
    description: '登録フォームの成功・入力エラー・通信エラーに加え、お知らせや警告など代表的なトースト通知を試す実験',
    component: lazy(() => import('./toast-notifications')),
  },
  {
    id: 'theme-switching',
    title: 'Theme Switching',
    description: 'CSS カスタムプロパティで Light / Dark / Ocean / Forest / Sunset の5テーマをリアルタイム切り替えする実験',
    component: lazy(() => import('./theme-switching')),
  },
  {
    id: 'notification-switch-laboratory',
    title: 'Notification Switch Laboratory',
    description: '通知方式を Toast / Dialog で切り替え、notifySuccess() という抽象APIを通じて保存完了通知を発火する実験',
    component: lazy(() => import('./notification-switch-laboratory')),
  },

  {
    id: 'currency-chart-window-lab',
    title: 'Currency Chart Window Lab',
    description: '36ヶ月分の通貨別保有量を積み上げ棒グラフで表示し、Toggle Groupで表示月数を切り替えつつドラッグ移動を試す実験',
    component: lazy(() => import('./currency-chart-window-lab')),
  },
  {
    id: 'currency-chart-window-lab-scratch',
    title: '通貨別つみたて棒グラフ（自前描画版）',
    description: 'Recharts を使わず SVG + d3-scale + Radix Slider で再構築した、36ヶ月の通貨別積み上げ棒グラフ実験',
    component: lazy(() => import('./currency-chart-window-lab-scratch')),
  },
  {
    id: 'currency-chart',
    title: 'Currency Chart',
    description: 'Recharts の積み上げ棒グラフで12ヶ月分の通貨別保有量を可視化する実験',
    component: lazy(() => import('./currency-chart')),
  },
  {
    id: 'financial-chart',
    title: 'Financial Chart',
    description: 'Canvas + d3-scale で実装したローソク足 / ラインチャート。テーマ切替・リサイズ・最新価格ライン対応',
    component: lazy(() => import('./financial-chart')),
  },
  {
    id: 'react-tomcat-checklist',
    title: 'React + Tomcat 構成確認チェックリスト',
    description: 'Radix UI Checkbox を使った生産デプロイ前の確認チェックリスト 30 項目版',
    component: lazy(() => import('./react-tomcat-checklist')),
  },
  {
    id: 'sma-wasm-benchmark',
    title: 'SMA WASM Benchmark',
    description: 'JavaScript 版と Rust/WASM 版の単純移動平均（SMA）計算速度を比較する CPU 集約処理ベンチマーク',
    component: lazy(() => import('./sma-wasm-benchmark')),
  },
];
