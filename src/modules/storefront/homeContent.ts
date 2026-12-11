import type { RootCategory } from "@/modules/catalog/schemas";

export type BestsellersSectionCategory = {
  name: string;
  rootCategory: RootCategory;
  id?: string;
};

export const bestsellersSectionCategories: BestsellersSectionCategory[] = [
  {
    name: "czółenka",
    rootCategory: "obuwie damskie",
  },
  {
    name: "klapki basenowe",
    rootCategory: "obuwie damskie",
  },
  {
    name: "kapcie",
    rootCategory: "obuwie damskie",
  },
  {
    name: "baleriny",
    rootCategory: "obuwie damskie",
  },
  {
    name: "trampki",
    rootCategory: "obuwie dziecięce",
  },
  {
    name: "sportowe",
    rootCategory: "obuwie dziecięce",
  },
  {
    name: "baleriny",
    rootCategory: "obuwie dziecięce",
  },
  {
    name: "klapki",
    rootCategory: "obuwie dziecięce",
  },
  {
    name: "półbuty",
    rootCategory: "obuwie męskie",
  },
  {
    name: "klapki",
    rootCategory: "obuwie męskie",
  },
  {
    name: "kapcie",
    rootCategory: "obuwie męskie",
  },
  {
    name: "halówki",
    rootCategory: "obuwie męskie",
  },
] as const;

export type HomeSliderBanner = {
  imageSrc: string;
  heading: string;
  subheading: string;
  destination: {
    rootCategory: RootCategory;
    categoryName: string;
    categoryId?: string;
  };
};

export const homeSliderBanners: HomeSliderBanner[] = [
  {
    imageSrc: "/home-slider/1.jpg",
    heading: "Kalosze dziecięce",
    subheading: "Na deszczowe spacery i beztroską zabawę",
    destination: {
      rootCategory: "obuwie dziecięce",
      categoryName: "kalosze",
    },
  },
  {
    imageSrc: "/home-slider/2.jpg",
    heading: "Półbuty damskie",
    subheading: "Elegancja i komfort na jesienne dni",
    destination: {
      rootCategory: "obuwie damskie",
      categoryName: "półbuty",
    },
  },
  {
    imageSrc: "/home-slider/3.jpg",
    heading: "Półbuty męskie",
    subheading: "Klasyka i elegancja na każdą okazję",
    destination: {
      rootCategory: "obuwie męskie",
      categoryName: "półbuty",
    },
  },
  {
    imageSrc: "/home-slider/4.jpg",
    heading: "Czółenka damskie",
    subheading: "Ponadczasowa elegancja w najlepszym wydaniu",
    destination: {
      rootCategory: "obuwie damskie",
      categoryName: "czółenka",
    },
  },
];
