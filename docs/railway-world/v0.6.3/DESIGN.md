# 6つの駅、6つの街

駅を選び「街並み」を開く。既存の列車視点では列車の位置が主役になるため、街へ移るときは駅を選ぶ。地図からは徒歩経路を表示したまま3Dへ移れる。駅・施設・中心・倍率・経路は従来の地図メモリに残る。

建物の原本は world/buildings.ts、街路・標高は streets.ts、敷地と入口は city.ts。Node 24 で `node scripts/railway-bake.mjs` を実行すると6地区と造成範囲を更新する。手編集しない。三角形や看板はブラウザで組み立てる。座標は全線共通のメートル。鉄道の x は起点からの距離、海側が +z。標高は駅地盤を -2.3m に合わせる。運行・時計・音響のロジックは変更しない。

[地区](DISTRICTS.md) ／ [建築](ARCHITECTURE.md) ／ [視点](LANDMARKS.md) ／ [読込](STREAMING.md) ／ [植生](VEGETATION.md) ／ [写真](VISUAL-REVIEW.md) ／ [実測](PERFORMANCE.md) ／ [試験](TEST-RESULTS.md) ／ [次の課題](NEXT.md)
