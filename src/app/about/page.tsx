import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/ui/Photo";
import { Reveal } from "@/components/ui/Reveal";
import { Ticker } from "@/components/ui/Ticker";

export const metadata: Metadata = { title: "История бренда", description: "Sloyka — семейный бренд из Санкт-Петербурга: авторские подставки, подиумы, фотореквизит и предметы декора из пластика.", alternates: { canonical: "/about" } };

// Тексты — заказчик, 26.11. Вёрстка фото (28.11): без масок-фигур — фото целиком, «полароиды» с лентой, плитки и мозаика
const lines = [
  { href: "/catalog?line=podium", src: "/photos/podium-tower.webp", tag: "Podium", title: "Sloyka Podium", text: "Столики для тортов и модульные десертные столики для дома, праздников и фотосессий.", tone: "blue" },
  { href: "/catalog?line=market", src: "/photos/market-stand.webp", tag: "Market", title: "Sloyka Market", text: "Стенды для маркетов, кофеен и мастеров — с вашим логотипом.", tone: "sage" },
  { href: "/catalog?line=home", src: "/photos/waffle-desk-raspberry.webp", tag: "Art Decor", title: "Art Decor", text: "Органайзеры-вафли и шкатулки — сладкий декор для дома и рабочего стола.", tone: "blush" },
];

export default function AboutPage() {
  return (
    <>
      <section className="container page">
        <div className="about-hero">
          <Reveal effect="left">
            <p className="eyebrow">История бренда</p>
            <h1>
              <span className="script">Привет,</span> мы Sloyka!
            </h1>
            <p className="lead">
              Семейный бренд из Санкт-Петербурга, который начался с любви к эстетике и желания создавать красивые и
              функциональные вещи.
            </p>
            <p className="lead">
              Сегодня мы разрабатываем и производим авторские подставки, подиумы, фотореквизит и предметы декора из пластика.
            </p>
          </Reveal>
          {/* коллаж из трёх «полароидов» с малярной лентой */}
          <Reveal effect="fade" className="about-collage">
            <figure className="polaroid polaroid--a">
              <Photo src="/photos/fleur-trio.webp" alt="" eager />
            </figure>
            <figure className="polaroid polaroid--b">
              <Photo src="/photos/scene-pastel.webp" alt="" eager />
            </figure>
            <figure className="polaroid polaroid--c">
              <Photo src="/photos/stands-closeup.webp" alt="" />
              <figcaption>25 цветов</figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      <Ticker items={["сегодня одна сборка", "завтра другая", "детали меняются", "25 цветов"]} tone="blue" />

      <section className="section">
        <div className="container about-lines">
          {lines.map((l, i) => (
            <Reveal key={l.href} delay={i * 120}>
              <Link href={l.href} className={`about-tile about-tile--${l.tone}`}>
                <span className="about-tile__img">
                  <Photo src={l.src} alt={l.title} className="cover" />
                  <span className="about-tile__tag">{l.tag}</span>
                </span>
                <span className="about-tile__body">
                  <b>{l.title}</b>
                  <span className="muted">{l.text}</span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section--tight">
        <div className="container about-bento">
          <Reveal effect="drip" className="about-bento__big">
            <Photo src="/photos/cake-2000.webp" alt="Торт на подставке Sloyka" className="cover" />
          </Reveal>
          <Reveal effect="drip" delay={120}>
            <Photo src="/photos/boxes-houses.webp" alt="Шкатулки-домики" className="cover" />
          </Reveal>
          <Reveal effect="drip" delay={240}>
            <Photo src="/photos/how-legs.webp" alt="Ножки Sloyka разных форм" className="cover" />
          </Reveal>
        </div>
      </section>

      <section className="about-quote bg-gingham">
        <div className="container">
          <Reveal effect="fade">
            <blockquote>
              «Для нас Sloyka — это не просто подставки и декор, а возможность создавать пространство, в котором каждый продукт
              выглядит по-особенному.»
            </blockquote>
          </Reveal>
          <Link href="/catalog" className="btn">
            Перейти в каталог
          </Link>
        </div>
      </section>
    </>
  );
}
