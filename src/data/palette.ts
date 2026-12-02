// Фирменная палитра пластика Sloyka (25 цветов, 5 групп).
// HEX подобраны по картинке палитры — уточнить у заказчика точные значения.

// 01.12: 16 оттенков подкручены заказчиком в админке «Цвета» — чтобы рендер был похож на настоящий пластик
export type PaletteColor = { id: string; name: string; hex: string };
export type PaletteGroup = { id: string; title: string; subtitle: string; colors: PaletteColor[] };

export const palette: PaletteGroup[] = [
  {
    id: "milk",
    title: "Milk",
    subtitle: "молочные нейтральные",
    colors: [
      { id: "white", name: "Белый", hex: "#F1F0FF" },
      { id: "powder", name: "Пудра", hex: "#F1E1D9" },
      { id: "marzipan", name: "Марципан", hex: "#F7F2E8" },
      { id: "ivory", name: "Слоновая кость", hex: "#E5D7B3" },
    ],
  },
  {
    id: "pastel",
    title: "Pastel",
    subtitle: "мягкие цветные",
    colors: [
      { id: "butter", name: "Сливочное масло", hex: "#FEFFB8" },
      { id: "pistachio", name: "Фисташка", hex: "#E4FF99" },
      { id: "ice", name: "Ледяной", hex: "#C0EFF7" },
      { id: "raspberry-yogurt", name: "Малиновый йогурт", hex: "#F5D6DF" },
      { id: "flamingo", name: "Фламинго", hex: "#FFB8E1" },
      { id: "blueberry-yogurt", name: "Черничный йогурт", hex: "#EEB3FF" },
    ],
  },
  {
    id: "pop",
    title: "Pop",
    subtitle: "яркие акценты",
    colors: [
      { id: "green-apple", name: "Зелёное яблоко", hex: "#7EFF70" },
      { id: "strawberry-yogurt", name: "Клубничный йогурт", hex: "#EE536D" },
      { id: "cherry", name: "Вишня", hex: "#A92A2D" },
    ],
  },
  {
    id: "sweet",
    title: "Sweet",
    subtitle: "тёплые и вкусные",
    colors: [
      { id: "pumpkin-spice", name: "Пряная тыква", hex: "#D2724B" },
      { id: "caramel", name: "Карамель", hex: "#D89E66" },
      { id: "latte", name: "Латте", hex: "#D0A77B" },
      { id: "brownie", name: "Брауни", hex: "#896552" },
      { id: "dark-chocolate", name: "Горький шоколад", hex: "#6E5C4E" },
    ],
  },
  {
    id: "deep",
    title: "Deep",
    subtitle: "глубокие и контрастные",
    colors: [
      { id: "grey", name: "Серый", hex: "#A8B5BD" },
      { id: "bronze", name: "Бронза", hex: "#8A6F3D" },
      { id: "kombu", name: "Комбу", hex: "#54572B" },
      { id: "sea", name: "Морской", hex: "#196BAE" },
      { id: "pacific", name: "Тихий океан", hex: "#152B47" },
      { id: "blackberry", name: "Ежевичный сироп", hex: "#3F295D" },
      { id: "black", name: "Чёрный", hex: "#292929" },
    ],
  },
];

export const allColors: PaletteColor[] = palette.flatMap((g) => g.colors);

export function colorById(id: string): PaletteColor {
  return allColors.find((c) => c.id === id) ?? allColors[0];
}
