import type { SupportedCurrencyCode } from "@/lib/currencyCatalog";
import { CURRENCY_CATALOG, CURRENCY_MAP } from "@/lib/currencyCatalog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/shared/components/ui/select";

type Props = {
  value: SupportedCurrencyCode;
  onChange: (code: SupportedCurrencyCode) => void;
  disabled?: boolean;
  id?: string;
};

export function CurrencySelect({ value, onChange, disabled, id }: Props) {
  const current = CURRENCY_MAP[value];

  return (
    <Select
      disabled={disabled}
      value={value}
      onValueChange={(v) => onChange(v as SupportedCurrencyCode)}
    >
      <SelectTrigger id={id} className="h-11 text-left">
        <SelectValue placeholder="Seleccioná una moneda">
          <span className="inline-flex items-center gap-2 truncate">
            <span className="text-base" aria-hidden>
              {current.flagEmoji || "¤"}
            </span>
            <span>
              {current.nameEs}{" "}
              <span className="tabular-nums font-medium text-slate-400">{current.code}</span>
            </span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent sideOffset={4}>
        {CURRENCY_CATALOG.map((c) => (
          <SelectItem key={c.code} value={c.code}>
            <div className="flex flex-col gap-0.5">
              <span className="leading-tight">
                <span className="mr-2 inline-block text-base" aria-hidden>
                  {c.flagEmoji || "¤"}
                </span>
                {c.nameEs}{" "}
                <span className="tabular-nums text-slate-500">({c.code})</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Símbolo {c.symbol} · {c.decimals} dec.
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
