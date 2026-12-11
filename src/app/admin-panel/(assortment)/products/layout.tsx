import { ReactNode } from "react";
import { ProductTypeContextProvider } from "@/modules/catalog/components/ProductsTypeContext";
import ProductTypeSelector from "@/modules/catalog/components/ProductTypeSelector";

export default async function layout({ children }: { children: ReactNode }) {
  return (
    <ProductTypeContextProvider>
      <ProductTypeSelector />
      {children}
    </ProductTypeContextProvider>
  );
}
