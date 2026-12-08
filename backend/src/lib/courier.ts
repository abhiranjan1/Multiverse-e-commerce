import crypto from "crypto";

/**
 * Module 9: Shipping & Logistics. This is the integration surface for a
 * courier aggregator (Shiprocket/Delhivery/Pickrr-class API) — swap the
 * bodies of these two functions for real HTTP calls once COURIER_API_KEY
 * is set; nothing else in the codebase needs to change.
 */
export interface CreatedShipment {
  courier: string;
  trackingNumber: string;
  labelUrl: string | null;
}

export async function createShipment(params: {
  subOrderId: string;
  shippingAddressId: string;
}): Promise<CreatedShipment> {
  if (!process.env.COURIER_API_KEY) {
    // No aggregator configured — generate a traceable placeholder so the
    // rest of the order lifecycle (tracking page, status updates) still
    // works end to end in dev/demo, clearly marked as not a real courier.
    const trackingNumber = `DEV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    console.log(
      `[courier:skipped-no-key] generated placeholder tracking ${trackingNumber} for sub-order ${params.subOrderId}`
    );
    return { courier: "self", trackingNumber, labelUrl: null };
  }

  // Real integration point: POST to the courier aggregator's "create shipment"
  // endpoint with params.shippingAddressId and the sub-order's items/weight,
  // using process.env.COURIER_API_KEY. Return their tracking number + label URL.
  throw new Error("Courier API integration not implemented — replace this branch with the real HTTP call");
}

export interface TrackingEvent {
  status: string;
  description: string;
  timestamp: string;
}

export async function trackShipment(trackingNumber: string): Promise<TrackingEvent[]> {
  if (!process.env.COURIER_API_KEY) {
    return [
      {
        status: "created",
        description: `Placeholder tracking for ${trackingNumber} — no courier aggregator configured`,
        timestamp: new Date().toISOString(),
      },
    ];
  }
  throw new Error("Courier API integration not implemented — replace this branch with the real HTTP call");
}
