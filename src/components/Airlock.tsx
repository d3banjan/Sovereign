import { createSignal, onMount, onCleanup } from 'solid-js';
import './Airlock.css';

interface AirlockProps {
  onComplete: () => void;
}

export default function Airlock(props: AirlockProps) {
  const [phase, setPhase] = createSignal(0);
  let timers: ReturnType<typeof setTimeout>[] = [];

  onMount(() => {
    // Phase 1: warm the background (800ms in)
    timers.push(setTimeout(() => setPhase(1), 800));
    // Phase 2: show the word (2000ms in)
    timers.push(setTimeout(() => setPhase(2), 2000));
    // Phase 3: dissolve the word (3200ms in)
    timers.push(setTimeout(() => setPhase(3), 3400));
    // Phase 4: fade out entire airlock, then complete
    timers.push(setTimeout(() => setPhase(4), 4200));
    timers.push(setTimeout(() => props.onComplete(), 5000));
  });

  onCleanup(() => timers.forEach(clearTimeout));

  return (
    <div
      class="airlock"
      classList={{
        'airlock--warming': phase() >= 1,
        'airlock--fading': phase() >= 4,
      }}
    >
      <span
        class="airlock__word"
        classList={{
          'airlock__word--visible': phase() >= 2 && phase() < 3,
          'airlock__word--dissolving': phase() >= 3,
        }}
      >
        Sanctuary
      </span>
    </div>
  );
}
