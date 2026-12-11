import { ReactNode } from "react";
import { ProductTypeContextProvider } from "@/components/adminPanel/assortment/ProductsTypeContext";
import ProductTypeSelector from "@/components/adminPanel/assortment/ProductTypeSelector";

export default async function layout({ children }: { children: ReactNode }) {
  return (
    <ProductTypeContextProvider>
      <ProductTypeSelector />
      {children}
    </ProductTypeContextProvider>
  );
}
