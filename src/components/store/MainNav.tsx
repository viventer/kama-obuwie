import { getCategoriesByRoot } from "@/modules/storefront/server/queries";
import MainNavClient from "./MainNavClient";

export default async function MainNav() {
  return <MainNavClient categoriesByRoot={await getCategoriesByRoot()} />;
}
