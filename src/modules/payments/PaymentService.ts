export type PaymentMethod = "cash" | "card" | "mixed";

export type ProcessPaymentInput = {
  amount: number;
  method: PaymentMethod;
  cashAmount: number;
  cardAmount: number;
  reference?: string;
};

export type ProcessPaymentResult = {
  provider: "manual" | "stripe" | "paypal";
  status: "manual_confirmed" | "approved";
  reference?: string;
};

function hasStripeConfig() {
  return Boolean(import.meta.env.VITE_STRIPE_PUBLIC_KEY);
}

function hasPayPalConfig() {
  return Boolean(import.meta.env.VITE_PAYPAL_CLIENT_ID);
}

export const paymentService = {
  async process(input: ProcessPaymentInput): Promise<ProcessPaymentResult> {
    const isProd = import.meta.env.PROD;

    if (input.method === "cash") {
      return { provider: "manual", status: "manual_confirmed", reference: input.reference };
    }

    if (isProd && hasStripeConfig()) {
      // In this frontend-only stage, we simulate provider confirmation.
      // Real capture should be done via secure backend endpoint/webhook.
      return { provider: "stripe", status: "approved", reference: input.reference };
    }

    if (isProd && hasPayPalConfig()) {
      return { provider: "paypal", status: "approved", reference: input.reference };
    }

    return { provider: "manual", status: "manual_confirmed", reference: input.reference };
  }
};
