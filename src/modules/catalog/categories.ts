import { Category } from "./schemas";

export const getCategoryDisplayName = (
  category: Pick<Category, "name" | "rootCategory">,
): string => {
  if (category.rootCategory.includes("akcesoria")) return "Akcesoria";

  const nameSuffix: string = category.rootCategory.split(" ")[1];

  return `${category.name} ${nameSuffix}`;
};
