import type { CanvasEvent } from '~/orchestrator/event-protocol';

type Subscriber = (event: CanvasEvent) => void;
type BatchEndSubscriber = () => void;

export interface EventStream {
  emit(event: CanvasEvent): void;
  emitBatch(events: CanvasEvent[]): void;
  subscribe(fn: Subscriber): () => void;
  subscribeToType(type: string, fn: Subscriber): () => void;
  subscribeToAgent(agent: string, fn: Subscriber): () => void;
  subscribeToBatchEnd(fn: BatchEndSubscriber): () => void;
  getLog(): CanvasEvent[];
}

export function createEventStream(): EventStream {
  const subscribers = new Set<Subscriber>();
  const batchEndSubscribers = new Set<BatchEndSubscriber>();
  const log: CanvasEvent[] = [];

  function processEvent(event: CanvasEvent): void {
    // Handle superseding: mark the replaced event
    if (event.category === 'superseding' && event.payload != null) {
      const payload = event.payload as { replacesEventId?: string };
      if (payload.replacesEventId) {
        const target = log.find((e) => e.id === payload.replacesEventId);
        if (target) {
          target.supersededBy = event.id;
        }
      }
    }

    log.push(event);

    for (const fn of subscribers) {
      fn(event);
    }
  }

  return {
    emit(event: CanvasEvent): void {
      processEvent(event);
    },

    emitBatch(events: CanvasEvent[]): void {
      for (const event of events) {
        processEvent(event);
      }
      for (const fn of batchEndSubscribers) {
        fn();
      }
    },

    subscribe(fn: Subscriber): () => void {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },

    subscribeToType(type: string, fn: Subscriber): () => void {
      const wrapper: Subscriber = (event) => {
        if (event.type === type) fn(event);
      };
      subscribers.add(wrapper);
      return () => {
        subscribers.delete(wrapper);
      };
    },

    subscribeToAgent(agent: string, fn: Subscriber): () => void {
      const wrapper: Subscriber = (event) => {
        if (event.sourceAgent === agent) fn(event);
      };
      subscribers.add(wrapper);
      return () => {
        subscribers.delete(wrapper);
      };
    },

    subscribeToBatchEnd(fn: BatchEndSubscriber): void {
      batchEndSubscribers.add(fn);
    },

    getLog(): CanvasEvent[] {
      return [...log];
    },
  };
}
