import { createSignal, Show, onMount } from 'solid-js';
import Airlock from './components/Airlock';
import Workspace from './components/Workspace';
import { initDatabase } from './db';

export default function App() {
  const [showAirlock, setShowAirlock] = createSignal(true);
  const [dbReady, setDbReady] = createSignal(false);

  onMount(async () => {
    const { lastUpdated } = await initDatabase();

    // Skip airlock if user was here less than 30 minutes ago
    const thirtyMinutesMs = 30 * 60 * 1000;
    if (lastUpdated > 0 && Date.now() - lastUpdated < thirtyMinutesMs) {
      setShowAirlock(false);
    }

    setDbReady(true);
  });

  return (
    <Show when={dbReady()} fallback={<div />}>
      <Show
        when={showAirlock()}
        fallback={<Workspace />}
      >
        <Airlock onComplete={() => setShowAirlock(false)} />
      </Show>
    </Show>
  );
}
