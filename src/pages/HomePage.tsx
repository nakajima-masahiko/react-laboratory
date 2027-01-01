import { Link, useSearchParams } from 'react-router-dom';
import { experiments } from '../experiments/registry';
import './HomePage.css';

const recent = ['western-race', 'real-tennis', 'dog-chase-park', 'white-descent', 'kart-rush'];
const immersive = ['sea-turtle', 'aquarium-walk', 'skytree-visualizer', 'shiro-yado', 'aquarium-ux', 'pterosaur-launch'];
const featured = 'railway-world';
const galleryIds = new Set([featured, ...recent, ...immersive]);
const technical = experiments.filter(e => !galleryIds.has(e.id));
const raw = 'https://raw.githubusercontent.com/nakajima-masahiko/react-laboratory/main/';
const gallery = import.meta.env.BASE_URL + 'gallery/';
const visuals: Record<string, { image?: string; symbol: string; color: string }> = {
  'railway-world': { image: raw + 'docs/railway-world/v0.2/screens/final/sea.webp', symbol: '🚆', color: '#315d72' },
  'western-race': { image: gallery + 'western-race.webp', symbol: '🏇', color: '#99623b' },
  'real-tennis': { image: gallery + 'real-tennis.webp', symbol: '🎾', color: '#39745a' },
  'dog-chase-park': { image: gallery + 'dog-chase-park.webp', symbol: '🐕', color: '#59764b' },
  'white-descent': { image: gallery + 'white-descent.webp', symbol: '⛷', color: '#527a9a' },
  'kart-rush': { image: raw + 'artifacts/demos/2026-10-07/kart-rush.png', symbol: '🏎', color: '#164c70' },
  'sea-turtle': { image: raw + 'artifacts/demos/2026-10-07/sea-turtle.png', symbol: '🐢', color: '#176c76' },
  'aquarium-walk': { image: import.meta.env.BASE_URL + 'aquarium-walk/open-ocean.webp', symbol: '🐋', color: '#17446b' },
  'skytree-visualizer': { image: gallery + 'skytree-visualizer.webp', symbol: '🗼', color: '#54627f' },
  'shiro-yado': { image: raw + 'artifacts/demos/2026-10-07/shiro-yado.png', symbol: '🏨', color: '#82745d' },
  'aquarium-ux': { image: gallery + 'aquarium-ux.webp', symbol: '🐠', color: '#175c72' },
  'pterosaur-launch': { image: gallery + 'pterosaur-launch.webp', symbol: '🦴', color: '#a8794f' },
};

function Work({ id, hero = false }: { id: string; hero?: boolean }) {
  const exp = experiments.find(e => e.id === id);
  if (!exp) return null;
  const visual = visuals[id];
  return (
    <Link className={hero ? 'lab-work lab-hero' : 'lab-work'} to={`/experiments/${id}`}>
      <div className="lab-visual" style={{ backgroundColor: visual.color }}>
        <span aria-hidden="true">{visual.symbol}</span>
        {visual.image && <img src={visual.image} alt="" loading={hero ? 'eager' : 'lazy'} onError={e => { e.currentTarget.hidden = true; }} />}
      </div>
      <div className="lab-copy">
        {hero && <small>FEATURED PROJECT / 最新の作品</small>}
        <h3>{exp.title}</h3>
        <p>{exp.description}</p>
        <span className="lab-launch">体験する →</span>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const [params] = useSearchParams();
  const archive = params.get('view') === 'technical';
  return (
    <main className="lab-gallery">
      <header className="lab-header">
        <Link to="/" className="lab-brand">REACT / LABORATORY</Link>
        <nav aria-label="サイト内ナビゲーション"><Link to="/">作品</Link><Link to="/?view=technical">技術実験室</Link><a href="https://github.com/nakajima-masahiko/react-laboratory">GitHub ↗</a></nav>
      </header>
      {archive ? <>
        <h1>Technical Laboratory</h1>
        <p>UIコンポーネント、チャート、描画、パフォーマンスなどの技術検証。</p>
        <div className="lab-archive">{technical.map(exp => <Link key={exp.id} to={`/experiments/${exp.id}`}><h3>{exp.title}</h3><p>{exp.description}</p></Link>)}</div>
        <Link to="/">← 作品ギャラリーへ</Link>
      </> : <>
        <div className="lab-intro"><small>INTERACTIVE WORLDS &amp; EXPERIMENTS</small><h1>React Laboratory</h1><p>生成AIとともに、遊び、観察し、技術の可能性を探る。ブラウザで体験できる作品集。</p></div>
        <Work id={featured} hero />
        <section><h2>Recent Works <small>最近の作品</small></h2><div className="lab-grid">{recent.map(id => <Work key={id} id={id} />)}</div></section>
        <section><h2>Immersive Experiences <small>世界をめぐる</small></h2><div className="lab-grid">{immersive.map(id => <Work key={id} id={id} />)}</div></section>
        <section className="lab-technical"><h2>Technical Laboratory</h2><p>React、Canvas、チャート、UIなどの技術検証 {technical.length} 件。</p><Link to="/?view=technical">技術実験の一覧を見る →</Link></section>
      </>}
      <footer>React Laboratory · Interactive experiments</footer>
    </main>
  );
}
