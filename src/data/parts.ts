// Комплектующие для конструктора. Цены и правила — из сторис Sloyka.
// Когда появится бэкенд и админ-панель, эти данные переедут в базу.

/* ---------- Sloyka Podium: модульные десертные столики ---------- */

export type PodiumId = "bonbon" | "fleur" | "cappottina" | "classic";
export type LegId = "piccola" | "pumpkin" | "souffle" | "muff" | "grande";
export type HomeExtraId = "nuts" | "flower" | "honey" | "attico";

export type HomePart<T extends string> = {
  id: T;
  name: string;
  price: number;
  note: string;
  /** логотип на столешнице за фиксированную доплату (Classic — 500 ₽, Cappottina — 500 ₽, врезной); заказчик, 28.11 */
  logo?: number;
  /** диаметр столешницы, см (заказчик: Bonbon, Fleur, Classic — 24, Cappottina — 27) */
  diameter?: number;
};

export const podiums: HomePart<PodiumId>[] = [
  { id: "bonbon", name: "Bonbon", price: 1500, note: "Игривый, лёгкий, с шариками по краю", diameter: 24 },
  { id: "fleur", name: "Fleur", price: 1300, note: "Цветочный столик со сменными вкладышами", diameter: 24 },
  { id: "cappottina", name: "Cappottina", price: 1700, note: "Элегантный, превращается во фруктовницу", logo: 500, diameter: 27 },
  // заказчик, 23.11: столешница как у Muffin и Marble, чуть ниже; логотип +500 ₽
  { id: "classic", name: "Classic", price: 1500, note: "Классическая круглая столешница, как у Muffin и Marble", logo: 500, diameter: 24 },
];

export const legs: (HomePart<LegId> & { height: number; doubleSided: boolean })[] = [
  { id: "piccola", name: "Piccola", price: 700, height: 8, doubleSided: true, note: "8 см, двустороннее крепление" },
  { id: "pumpkin", name: "Pumpkin", price: 900, height: 8, doubleSided: true, note: "8 см, двустороннее крепление" },
  { id: "souffle", name: "Souffle", price: 1000, height: 10, doubleSided: false, note: "10 см" },
  { id: "muff", name: "Muff", price: 800, height: 12, doubleSided: false, note: "12 см" },
  { id: "grande", name: "Grande", price: 1300, height: 14, doubleSided: false, note: "14 см" },
];

/** hidden — деталь не показываем ни в каталоге, ни в конструкторе (Attico убран по решению заказчика 27.10, остаётся только внутри сборок Palazzo и Dei Dolci) */
export const homeExtras: (HomePart<HomeExtraId> & { forPodium: PodiumId; requiresLeg?: LegId; hidden?: boolean })[] = [
  { id: "nuts", name: "Вкладыш Nuts", price: 800, forPodium: "fleur", note: "Для орешков" },
  { id: "flower", name: "Вкладыш Flower", price: 750, forPodium: "fleur", note: "Для шоколадных яиц, трюфелей, конфет" },
  { id: "honey", name: "Вкладыш Honey", price: 700, forPodium: "fleur", note: "Для макаронс, моти, десертов до 5 см" },
  {
    id: "attico",
    name: "Attico",
    price: 1000,
    forPodium: "cappottina",
    requiresLeg: "grande",
    hidden: true,
    note: "Дополнительный подиум — столик становится фруктовницей. Только с ножкой Grande",
  },
];

/** Ножки, которые можно ставить ярусом над основной (двустороннее крепление). */
export const stackableLegs: LegId[] = legs.filter((l) => l.doubleSided).map((l) => l.id);

/* ---------- Sloyka Market: стенды ---------- */

export type MarketBase = { id: string; name: string; price: number; levels: number; note: string; specs: string[] };
export type MarketPodium = { id: string; name: string; price: number; group: string; specs: string[] };

export const marketBases: MarketBase[] = [
  {
    id: "florence",
    name: "Флоренция",
    price: 600,
    levels: 2,
    note: "Двухуровневая база (без подиумов)",
    specs: ["Глубина 14 см", "Высота 7,5 и 14,5 см", "Комплект: 2 ножки"],
  },
  {
    id: "paris",
    name: "Париж",
    price: 1000,
    levels: 3,
    note: "Трёхуровневая база с вашим логотипом в подарок",
    specs: ["Глубина 21 см", "Высота 5,5 / 11 / 16,5 см", "Комплект: 2 ножки, 2 логотипа", "Логотип — в подарок; можно без него: останется вырез под наклейку, цена та же"],
  },
  {
    id: "babylon",
    name: "Вавилон",
    price: 900,
    levels: 3,
    note: "Трёхуровневая база (без подиумов)",
    specs: ["Глубина 21 см", "Высота 7,5 / 14,5 / 21,5 см", "Комплект: 2 ножки"],
  },
];

// Размеры по матрице 03.11: Д × Г × В общие, в скобках — полезная зона (у Ложе и Патио — одна секция)
export const marketPodiums: MarketPodium[] = [
  { id: "cascade-1", name: "Каскад-1", price: 700, group: "Каскад", specs: ["25 × 8 × 3 см (полезная зона 24,5 × 2,5 × 1,5 см)", "Вынос 1 см"] },
  { id: "cascade-2", name: "Каскад-2", price: 700, group: "Каскад", specs: ["25 × 8 × 4 см (полезная зона 24,5 × 2,5 × 1,5 см)", "Вынос 1 см"] },
  { id: "cascade-3", name: "Каскад-3", price: 700, group: "Каскад", specs: ["25 × 8 × 5 см (полезная зона 24,5 × 2,5 × 1,5 см)", "Вынос 1 см"] },
  { id: "tribune-2", name: "Трибуна-2", price: 900, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 24,5 × 3 × 2 см)", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  { id: "tribune-3", name: "Трибуна-3", price: 1000, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 24,5 × 2,5 × 2 см)", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  { id: "amphitheatre", name: "Амфитеатр-8", price: 950, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 6 × 3 × 2 см)", "8 секций", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  // новая версия (заказчик, 23.11): 6 секций по 89 мм, остальное как у Амфитеатра-8
  { id: "amphitheatre-6", name: "Амфитеатр-6", price: 950, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 8,9 × 3 × 2 см)", "6 секций", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  // новая (заказчик, 07.12): 12 секций 3,9 × 3 × 2 см. Цена как у Амфитеатра-6 — уточнить
  { id: "amphitheatre-12", name: "Амфитеатр-12", price: 950, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 3,9 × 3 × 2 см)", "12 секций", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  { id: "agora", name: "Агора", price: 800, group: "Трибуна", specs: ["25 × 7 × 9,5 см (полезная зона 4 × 3 × 1,5 см)", "Подъём 2,5 см", "Только на ножки Флоренция и Вавилон"] },
  { id: "diadem", name: "Диадема", price: 1250, group: "Диадема", specs: ["25 × 7 × 1,5 см", "Высота со вставкой-крючками 17,5 см, со вставкой для пусетов 13,5 см", "Подиум + вставка-крючки + вставка для пусетов", "Ставится только наверх, вместо короны"] },
  { id: "marseille-21", name: "Марсель-21", price: 400, group: "Марсель", specs: ["21 × 8 × 0,5 см", "Вынос 1 см", "Только в комбо с Маркизой-21 и Марселем-21"] },
  { id: "marseille-25", name: "Марсель-25", price: 500, group: "Марсель", specs: ["25 × 8 × 0,5 см", "Вынос 1 см"] },
  { id: "marquise-21", name: "Маркиза-21", price: 500, group: "Маркиза", specs: ["21 × 7,5 × 3,5 см", "Свес 3 см, вынос 0,5 см", "Только в комбо с Маркизой-21 и Марселем-21"] },
  { id: "marquise-25", name: "Маркиза-25", price: 600, group: "Маркиза", specs: ["25 × 7,5 × 3,5 см", "Свес 3 см, вынос 0,5 см"] },
  { id: "loge-1", name: "Ложе-1", price: 600, group: "Ложе", specs: ["25 × 7 × 1,5 см (полезная зона 24,5 × 6,5 × 1 см)", "1 секция"] },
  { id: "loge-2", name: "Ложе-2", price: 600, group: "Ложе", specs: ["25 × 7 × 1,5 см (полезная зона 12 × 6,5 × 1 см)", "2 секции"] },
  { id: "loge-3", name: "Ложе-3", price: 600, group: "Ложе", specs: ["25 × 7 × 1,5 см (полезная зона 8 × 6,5 × 1 см)", "3 секции"] },
  { id: "patio-1", name: "Патио-1", price: 600, group: "Патио", specs: ["25 × 7 × 2 см (полезная зона 24,5 × 6,5 × 1,5 см)", "1 секция"] },
  { id: "patio-2", name: "Патио-2", price: 600, group: "Патио", specs: ["25 × 7 × 2 см (полезная зона 12 × 6,5 × 1,5 см)", "2 секции"] },
  { id: "patio-3", name: "Патио-3", price: 600, group: "Патио", specs: ["25 × 7 × 2 см (полезная зона 8 × 6,5 × 1,5 см)", "3 секции"] },
];

export const crown = {
  id: "crown",
  name: "Корона",
  price: 1600,
  note: "Навес на двух стойках, ставится на любую базу. Под навесом — табличка под логотип (3 вида, у двух есть рамка) или 4 крючка (высота от подиума до крючка 19,5 см)",
};

/** Максимум подиумов на базе: по одному на уровень + один на столе снизу (как в примерах сборок). */
export function maxPodiums(base: MarketBase): number {
  return base.levels + 1;
}
