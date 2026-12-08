export interface Hotel {
  name: string; tagline: string | null; logoUrl: string | null; coverUrl: string | null; phone: string | null; address: string;
  lat: number; lng: number; themeColor: string; gstin: string | null; fssai: string | null;
  opensAt: number; closesAt: number; hours: string;
  maxDeliveryKm: number; minOrder: number; freeDeliveryAbove: number; packingCharge: number; deliveryBaseFee: number; gstRate: number;
  codEnabled: boolean; codMaxAmount: number; onlineEnabled: boolean;
  open: boolean; reason: string | null;
  distanceKm: number | null; deliverable: boolean | null; etaMinutes: number;
}

export interface Dish {
  id: string; name: string; description: string | null; price: number; isVeg: boolean; isAvailable: boolean; isBestseller: boolean;
  imageUrl: string | null; imageCredit?: string | null; categoryId: string;
  /** Average customer rating of orders with this dish (last 90 days); null until rated. */
  rating?: number | null; ratingCount?: number;
}
export interface MenuSection { id: string; name: string; items: Dish[] }

export interface Address { id: string; label: string; house: string; area: string; landmark: string | null; lat: number; lng: number }

export interface Bill {
  lines: { itemId: string; name: string; price: number; qty: number; lineTotal: number; available?: boolean }[];
  itemTotal: number; discount: number; couponCode: string | null; couponMessage: string | null; couponValid: boolean;
  packing: number; deliveryFee: number; deliveryFeeLabel: string; gst: number; tip: number; roundOff: number; total: number;
  distanceKm: number; blockers: string[]; hasAddress: boolean;
}

export type OrderStatus = "PAYMENT_PENDING" | "PAYMENT_FAILED" | "PLACED" | "PREPARING" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "REJECTED" | "CANCELLED";

export interface OrderEvent { id: string; type: string; status: OrderStatus | null; message: string; actorRole: string | null; createdAt: string }
export interface Order {
  id: string; number: string; status: OrderStatus; label?: string; userId: string;
  customerName: string | null; customerPhone: string; addressText: string; lat: number; lng: number; distanceKm: number;
  paymentMethod: "ONLINE" | "COD";
  itemTotal: number; discount: number; couponCode: string | null; packing: number; deliveryFee: number; gst: number; tip: number; roundOff: number; total: number;
  instructions: string | null; deliveryOtp?: string; prepMinutes: number | null; promisedMinutes: number;
  rejectReason: string | null; cancelReason: string | null;
  deliveryBoyId: string | null; boyPay: number;
  deliveryBoy: { id: string; name: string; vehicleNo: string | null; photoUrl: string | null; lat: number | null; lng: number | null; user: { phone: string } } | null;
  placedAt: string | null; acceptedAt: string | null; readyAt: string | null; assignedAt: string | null; pickedUpAt: string | null; deliveredAt: string | null; cancelledAt: string | null;
  cashCollected: number; cashSettledAt: string | null; rating: number | null; feedback: string | null;
  createdAt: string; updatedAt: string;
  items: { id: string; name: string; price: number; qty: number; isVeg: boolean; menuItemId: string | null }[];
  events: OrderEvent[];
  payments: { id: string; status: string; method: string; amount: number; gateway: string; refundAmount: number | null }[];
  boyLocation?: { lat: number; lng: number; heading: number | null; at: number } | null;
}

export interface BoyLive {
  id: string; name: string; vehicleNo: string | null; phone: string; isOnline: boolean;
  lat: number | null; lng: number | null; heading: number | null; lastPingAt: number | null; activeOrders: number; deliveredToday: number;
}
export interface Suggestion { id: string; name: string; free: boolean; distanceKm: number | null; reason: string }

export interface BoyLocationEvent { orderId: string; lat: number; lng: number; heading: number | null; accuracy?: number | null; leg?: "TO_HOTEL" | "TO_CUSTOMER"; etaMinutes?: number; distanceKm?: number; stopsBefore?: number; at: number }
