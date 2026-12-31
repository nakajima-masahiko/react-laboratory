# 都市データから画面まで

world/city.ts は Three.js や DOM に依存しない。駅名と快速停車は engine.ts を参照。地区の station は駅配列の添字、id は施設と共通の一意な識別子。area は用途の中心域であり、市境や施設の所属判定には使わない。沿線の外縁や隣接する集落は含まない。

- 地区ごとの residents、jobs、density、floors は調整用の仮定。[地区一覧](DISTRICTS.md)に記録。
- 施設は kind・point・site・entry を持つ。区画の列・行から中心を求め、南側の出入口へ walk を接続。metres は折れ線長の合計。daily、hours、week、users は将来の目的地選択に使う入力候補。[施設一覧](FACILITIES.md)の model は実装済み・近似表現・将来実装を区別できる。
- geography と街路軸は描画と将来の地物生成の接点。atlas.ts の屋根や樹木の装飾には住民・需要の意味を持たせない。3D化時は site を予約し、自動生成の住宅を除いてから施設IDに対応したモデルを置く。
- journeys.ts は施設IDを解決し、徒歩・乗車・下車後の折れ線を構成。coordinates.ts が画面との相互変換を担う。投影後の記号位置を実世界に戻して需要や線形を求めない。
