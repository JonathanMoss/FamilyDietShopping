import { EventEmitter } from "events";

export interface ShoppingEventPayload {
  type: "item_toggled" | "item_added" | "item_deleted" | "list_updated";
  listId: string;
  timestamp: number;
  itemId?: string;
  isChecked?: boolean;
}

const globalForEvents = globalThis as unknown as {
  __shoppingEventBus?: EventEmitter;
};

function getEventBus(): EventEmitter {
  if (!globalForEvents.__shoppingEventBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(100);
    globalForEvents.__shoppingEventBus = bus;
  }
  return globalForEvents.__shoppingEventBus;
}

export function emitShoppingEvent(payload: ShoppingEventPayload): void {
  getEventBus().emit(`shopping:${payload.listId}`, payload);
}

export function subscribeShoppingEvents(
  listId: string,
  handler: (payload: ShoppingEventPayload) => void
): () => void {
  const bus = getEventBus();
  const channel = `shopping:${listId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}
