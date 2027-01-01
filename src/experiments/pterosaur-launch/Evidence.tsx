import { BONES, REFERENCES, SOURCE_LABEL } from './content';
import type { Source } from './content';

const LONGEST = Math.max(...BONES.map((bone) => bone.mm));

/** 再現の根拠、骨の寸法、仮定と異論、参考文献 */
export default function Evidence() {
  return (
    <>
      <section className="ptero-band ptero-why">
        <h2>なぜ腕で跳ぶと考えるのか</h2>
        <div className="ptero-columns">
          <div>
            <h3>腕の骨が脚より際立って強い</h3>
            <p>
              Habib（2008）は、上腕骨と大腿骨の曲げ強度の比を鳥と比べました。アンハングエラを含む3種の翼竜は、調べたどの鳥よりも比が大きく、腕が離陸の主力だったという予測に合います。
            </p>
          </div>
          <div>
            <h3>現生の手本がいる</h3>
            <p>
              チスイコウモリは四肢で跳ねて地面から飛び立ちます。Griffinら（2024）の筋骨格モデルも、その動きの時間配分を翼竜に当てはめています。
            </p>
          </div>
          <div>
            <h3>てこの合計は四足が最大</h3>
            <p>
              同研究は翼幅5mの近縁種で34の筋を復元し、3種類の離陸を比べました。離陸に使える筋のモーメントアームの合計は、四足離陸で最大でした。ただし筋力そのものは未検証です。
            </p>
          </div>
        </div>
      </section>

      <section className="ptero-band">
        <h2>骨の長さは標本の実測値から</h2>
        <p>
          基準は国立科学博物館の <em lang="la">Anhanguera piscator</em> 完模式標本（NSM-PV
          19892）。欠けた翼の指骨は、近縁の AMNH 22552
          を中手骨の比1.49倍で拡大して補いました。脛骨も端が欠けているため、近縁種の大腿骨との比から求めました。
        </p>
        <dl className="ptero-bones">
          {BONES.map((bone) => (
            <div key={bone.name}>
              <dt>{bone.name}</dt>
              <dd>
                <i data-source={bone.source} style={{ width: `${(bone.mm / LONGEST) * 100}%` }} />
              </dd>
              <dd>{bone.mm} mm</dd>
            </div>
          ))}
        </dl>
        <ul className="ptero-key">
          {(Object.keys(SOURCE_LABEL) as Source[]).map((source) => (
            <li key={source}>
              <i data-source={source} />
              {SOURCE_LABEL[source]}
            </li>
          ))}
        </ul>
        <p>
          翼の骨を肩甲骨から順に足して2倍すると5.41m、自然な曲がりを見込む係数0.95を掛けると5.14m。文献の推定値約5mと合います。
        </p>
      </section>

      <section className="ptero-band ptero-limits">
        <h2>どこまでが根拠で、どこからが仮定か</h2>
        <div className="ptero-columns">
          <div>
            <h3>文献に基づく部分</h3>
            <ul>
              <li>沈み込み、後肢の伸展、前肢の伸展という順序と、合計1秒の長さ（Griffinら 2024）</li>
              <li>主要な骨の長さと翼幅</li>
              <li>翼の膜が足首まで届くこと。膜が完全に残る標本はすべて下腿か足首に付着します（Elginら 2011）</li>
            </ul>
          </div>
          <div>
            <h3>このモデルで置いた仮定</h3>
            <ul>
              <li>
                1秒の中の局面ごとの配分、関節角度、体の軌道。論文本文に数値がないため、接地と骨の長さが破綻しない値を選びました
              </li>
              <li>離地速度（前方3.2m/s、上方3.0m/s）、羽ばたき毎秒約2.2回、展翼にかかる約0.26秒</li>
              <li>胴と首の長さ、肉付き、体毛、体色</li>
            </ul>
          </div>
          <div>
            <h3>残る異論</h3>
            <ul>
              <li>二足離陸説もあります。Padianら（2021）は最大級の翼竜について、後肢で跳ぶ離陸を提案しました</li>
              <li>Griffinらも四足説を証明したとはしておらず、筋力の検討が必要だとしています</li>
              <li>離陸の瞬間を直接記録した化石はなく、これは有力な仮説の一つの再現です</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="ptero-band">
        <h2>参考文献</h2>
        <ul>
          {REFERENCES.map((ref) => (
            <li key={ref.url}>
              {ref.lead}
              <a href={ref.url}>{ref.title}</a>
              {ref.tail}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
