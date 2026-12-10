import Stripe from 'stripe';
import { AppError } from '../middlewares/error.js';

export interface CheckoutLineItem {
  name: string;
  description?: string;
  unitPriceCents: number;
  quantity: number;
}

export interface CreateCheckoutSessionInput {
  orderId: number;
  userId: number;
  items: CheckoutLineItem[];
  frontendUrl: string;
}

let cachedClient: Stripe | null = null;
let cachedKey: string | null = null;

const PLACEHOLDER_STRIPE_KEYS = new Set(['sk_test_reemplazar', 'rk_test_reemplazar']);
const PLACEHOLDER_WEBHOOK_SECRETS = new Set(['whsec_reemplazar']);

/**
 * Devuelve una instancia única del cliente de Stripe inicializada bajo demanda.
 */
export function getStripeClient(): Stripe {
  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey || PLACEHOLDER_STRIPE_KEYS.has(apiKey)) {
    throw new AppError(
      500,
      'STRIPE_NOT_CONFIGURED',
      'Falta configurar STRIPE_SECRET_KEY en el servidor',
    );
  }

  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new Stripe(apiKey);
    cachedKey = apiKey;
  }

  return cachedClient;
}

/**
 * Fachada aislada de Stripe para crear sesiones de Checkout y verificar firmas de webhook.
 * Mantenerla separada permite mockear la llamada externa en tests manteniendo la firma real.
 */
export const stripeService = {
  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<{ id: string; url: string }> {
    const stripe = getStripeClient();
    const baseUrl = input.frontendUrl.replace(/\/+$/, '');

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: input.items.map((item) => ({
        price_data: {
          currency: 'usd',
          unit_amount: item.unitPriceCents,
          product_data: {
            name: item.name,
            ...(item.description ? { description: item.description } : {}),
          },
        },
        quantity: item.quantity,
      })),
      metadata: {
        orderId: String(input.orderId),
        userId: String(input.userId),
      },
      success_url: `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/checkout/cancel?session_id={CHECKOUT_SESSION_ID}`,
    });

    if (!session.url) {
      throw new Error('Stripe no devolvió una URL de Checkout');
    }

    return { id: session.id, url: session.url };
  },

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret || PLACEHOLDER_WEBHOOK_SECRETS.has(webhookSecret)) {
      throw new AppError(
        500,
        'STRIPE_NOT_CONFIGURED',
        'Falta configurar STRIPE_WEBHOOK_SECRET en el servidor',
      );
    }

    const stripe = getStripeClient();
    return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  },
};
