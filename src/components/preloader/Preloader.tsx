import { AnimatedLogo } from "@/components/ui/AnimatedLogo";
import { DRIP_WIDTH, dripPath } from "./drip";
import { PreloaderController } from "./PreloaderController";

/*
 * Прелоадер «глазурь»: сверху стекают три слоя — голубой, карамельный и шоколадный,
 * как глазурь по торту. Когда страница загрузилась, слои стекают вниз и открывают сайт.
 * Показывается один раз за визит (sessionStorage), при prefers-reduced-motion — просто плавно исчезает.
 * Разметка рендерится на сервере, чтобы закрыть страницу ещё до загрузки JS.
 */

const layers = [
  { color: "var(--blue-200)", seed: 11, depth: 150 },
  { color: "var(--caramel-200)", seed: 23, depth: 120 },
  { color: "var(--choc)", seed: 37, depth: 170 },
];

export function Preloader() {
  return (
    <div id="preloader" className="preloader" aria-hidden="true">
      {/* магазин: глазурь */}
      <div className="preloader__shop">
        {layers.map((l, i) => (
          <div key={i} className="preloader__layer" style={{ ["--i" as string]: i, background: l.color }}>
            <svg className="preloader__drip" viewBox={`0 0 ${DRIP_WIDTH} 220`} preserveAspectRatio="none" focusable="false">
              <path d={dripPath(l.seed, l.depth)} fill={l.color} />
            </svg>
          </div>
        ))}
        <div className="preloader__logo">
          <AnimatedLogo className="preloader__mark" tone="light" autoplay="now" delay={950} speed={0.62} replayOnHover={false} />
        </div>
      </div>
      {/* SLOYKA CLUB (18.12): тёмно-бордовый занавес раскрывается влево-вправо, надпись с переливом, CLUB золотой */}
      <div className="preloader__club">
        <div className="pclub__logo">
          <span className="pclub__sloyka">SLOYKA</span>
          <span className="pclub__club">CLUB</span>
        </div>
        <div className="pclub__curtain pclub__curtain--l" />
        <div className="pclub__curtain pclub__curtain--r" />
      </div>
      <PreloaderController />
    </div>
  );
}

/**
 * Инлайн-скрипт в <head>: решает до отрисовки, показывать ли прелоадер.
 * Страховка (08.12): если JS сайта за 6 с так и не запустился (старый телефон, обрыв сети,
 * старая версия страницы после обновления), убираем заставку и класс js — тогда блоки
 * с анимацией появления (.js .reveal) просто видны сразу, а не остаются прозрачными.
 * Раньше заставку убирал только React-компонент, и без него она висела вечно.
 */
export const preloaderBootScript = `(function(){var d=document.documentElement;d.classList.add('js');var p=location.pathname;if(p.indexOf('/admin')===0){d.classList.add('no-preload');return}var club=p==='/club'||p.indexOf('/club/')===0;if(club)d.classList.add('is-club');try{if(sessionStorage.getItem(club?'sloyka_club_preloaded':'sloyka_preloaded')){d.classList.add('no-preload');return}}catch(e){}d.classList.add('is-preloading')})();setTimeout(function(){if(window.__sloykaReady)return;var d=document.documentElement;d.classList.remove('is-preloading','js');d.classList.add('no-preload')},6000);`;
