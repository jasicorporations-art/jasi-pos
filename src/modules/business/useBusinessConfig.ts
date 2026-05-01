import { useMemo } from "react";
import { useBranch } from "@/modules/branch/useBranch";

type UnitOption = "Unidades" | "Mts" | "Lbs" | "Kg";

type BusinessConfig = {
  businessType: "general" | "supermercado" | "ferreteria" | "repuestos" | "ropa";
  productSearchPlaceholder: string;
  showWeightField: boolean;
  showExpiryField: boolean;
  showVehicleFields: boolean;
  unitOptions: UnitOption[];
  invoiceProductDescriptorLabel: string;
};

export function useBusinessConfig(): BusinessConfig {
  const { activeBusinessType } = useBranch();

  return useMemo(() => {
    if (activeBusinessType === "repuestos") {
      return {
        businessType: "repuestos",
        productSearchPlaceholder: "Buscar por Código o Modelo",
        showWeightField: false,
        showExpiryField: false,
        showVehicleFields: true,
        unitOptions: ["Unidades"],
        invoiceProductDescriptorLabel: "Marca / Modelo"
      };
    }
    if (activeBusinessType === "supermercado") {
      return {
        businessType: "supermercado",
        productSearchPlaceholder: "Buscar por nombre o código de barras",
        showWeightField: true,
        showExpiryField: true,
        showVehicleFields: false,
        unitOptions: ["Unidades", "Kg"],
        invoiceProductDescriptorLabel: "Vencimiento / Lote"
      };
    }
    if (activeBusinessType === "ferreteria") {
      return {
        businessType: "ferreteria",
        productSearchPlaceholder: "Buscar por nombre o referencia",
        showWeightField: false,
        showExpiryField: false,
        showVehicleFields: false,
        unitOptions: ["Unidades", "Mts", "Lbs"],
        invoiceProductDescriptorLabel: "Unidad / Referencia"
      };
    }
    if (activeBusinessType === "ropa") {
      return {
        businessType: "ropa",
        productSearchPlaceholder: "Buscar por nombre o SKU",
        showWeightField: false,
        showExpiryField: false,
        showVehicleFields: false,
        unitOptions: ["Unidades"],
        invoiceProductDescriptorLabel: "Talla / Color"
      };
    }
    return {
      businessType: "general",
      productSearchPlaceholder: "Buscar producto",
      showWeightField: false,
      showExpiryField: false,
      showVehicleFields: false,
      unitOptions: ["Unidades"],
      invoiceProductDescriptorLabel: "Descripción adicional"
    };
  }, [activeBusinessType]);
}
