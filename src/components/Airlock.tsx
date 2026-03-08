import { createSignal, onMount, onCleanup, Show, Switch, Match } from 'solid-js';
import { isTauri } from '~/db/database';
import NamePrompt from './Onboarding/NamePrompt';
import PreferenceSurvey from './Onboarding/PreferenceSurvey';
import './Airlock.css';

type OnboardingStep = 'name' | 'survey' | 'api-key' | 'done';

interface AirlockProps {
  onComplete: () => void;
}

async function getStore() {
  if (isTauri()) {
    const { Store } = await import('@tauri-apps/plugin-store');
    return Store.load('settings.json');
  }
  // Browser fallback
  return {
    async get(key: string) {
      const raw = localStorage.getItem(`sanctuary_setting_${key}`);
      if (raw === null) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    },
    async set(key: string, value: unknown) {
      localStorage.setItem(`sanctuary_setting_${key}`, JSON.stringify(value));
    },
    async save() {},
  };
}

async function loadOnboardingState(): Promise<{
  name: string | null;
  preferences: Record<string, string> | null;
  apiKey: string | null;
}> {
  const store = await getStore();
  const name = (await store.get('user_name')) as string | null;
  const preferences = (await store.get('user_onboarding_preferences')) as Record<string, string> | null;
  const apiKey = (await store.get('anthropic_api_key')) as string | null;
  return { name, preferences, apiKey };
}

async function saveName(name: string): Promise<void> {
  const store = await getStore();
  await store.set('user_name', name);
  if (store.save) await store.save();
}

async function savePreferences(prefs: Record<string, string>): Promise<void> {
  const store = await getStore();
  await store.set('user_onboarding_preferences', prefs);
  if (store.save) await store.save();
}

async function saveApiKey(key: string): Promise<void> {
  const store = await getStore();
  await store.set('anthropic_api_key', key);
  if (store.save) await store.save();
}

export default function Airlock(props: AirlockProps) {
  const [phase, setPhase] = createSignal(0);
  const [isFirstLaunch, setIsFirstLaunch] = createSignal(false);
  const [onboardingStep, setOnboardingStep] = createSignal<OnboardingStep>('name');
  const [onboardingReady, setOnboardingReady] = createSignal(false);
  const [userName, setUserName] = createSignal('');
  const [apiKeyInput, setApiKeyInput] = createSignal('');
  const [apiKeyError, setApiKeyError] = createSignal('');
  let timers: ReturnType<typeof setTimeout>[] = [];

  onMount(async () => {
    try {
      const state = await loadOnboardingState();
      const hasCompletedOnboarding = state.name !== null && state.preferences !== null;

      if (!hasCompletedOnboarding) {
        setIsFirstLaunch(true);
        // Determine which step to resume from
        if (state.name) {
          setUserName(state.name);
          if (state.preferences) {
            setOnboardingStep(state.apiKey ? 'done' : 'api-key');
          } else {
            setOnboardingStep('survey');
          }
        } else {
          setOnboardingStep('name');
        }
        // Warm the background, then show onboarding
        timers.push(setTimeout(() => setPhase(1), 400));
        timers.push(setTimeout(() => setOnboardingReady(true), 800));
      } else {
        // Returning user: play the standard transition animation
        startTransitionAnimation();
      }
    } catch (err) {
      console.error('[sanctuary] failed to load onboarding state:', err);
      // Fall back to standard transition on error
      startTransitionAnimation();
    }
  });

  function startTransitionAnimation() {
    timers.push(setTimeout(() => setPhase(1), 800));
    timers.push(setTimeout(() => setPhase(2), 2000));
    timers.push(setTimeout(() => setPhase(3), 3400));
    timers.push(setTimeout(() => setPhase(4), 4200));
    timers.push(setTimeout(() => props.onComplete(), 5000));
  }

  function finishOnboarding() {
    setOnboardingReady(false);
    setOnboardingStep('done');
    // Brief pause, then show "Sanctuary" word and transition out
    timers.push(setTimeout(() => setPhase(2), 200));
    timers.push(setTimeout(() => setPhase(3), 1600));
    timers.push(setTimeout(() => setPhase(4), 2400));
    timers.push(setTimeout(() => props.onComplete(), 3200));
  }

  async function handleNameSubmit(name: string) {
    try {
      await saveName(name);
      setUserName(name);
      setOnboardingStep('survey');
    } catch (err) {
      console.error('[sanctuary] failed to save name:', err);
      throw err;
    }
  }

  async function handleSurveyComplete(answers: Record<string, string>) {
    try {
      await savePreferences(answers);
      setOnboardingStep('api-key');
    } catch (err) {
      console.error('[sanctuary] failed to save preferences:', err);
      throw err;
    }
  }

  async function handleApiKeySubmit() {
    const key = apiKeyInput().trim();
    if (key.length === 0) {
      setApiKeyError('an API key is required for Sanctuary to work');
      return;
    }
    if (!key.startsWith('sk-ant-')) {
      setApiKeyError('that does not look like a valid Anthropic API key');
      return;
    }
    try {
      await saveApiKey(key);
      setApiKeyError('');
      finishOnboarding();
    } catch (err) {
      console.error('[sanctuary] failed to save API key:', err);
      throw err;
    }
  }

  function handleApiKeySkip() {
    finishOnboarding();
  }

  function handleApiKeyKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      handleApiKeySubmit();
    }
  }

  onCleanup(() => timers.forEach(clearTimeout));

  return (
    <div
      class="airlock"
      classList={{
        'airlock--warming': phase() >= 1,
        'airlock--fading': phase() >= 4,
      }}
    >
      <Show when={isFirstLaunch() && onboardingReady()}>
        <div class="airlock__onboarding">
          <Switch>
            <Match when={onboardingStep() === 'name'}>
              <NamePrompt onSubmit={handleNameSubmit} />
            </Match>
            <Match when={onboardingStep() === 'survey'}>
              <PreferenceSurvey onComplete={handleSurveyComplete} />
            </Match>
            <Match when={onboardingStep() === 'api-key'}>
              <div class="onboarding-card">
                <h2 class="onboarding-card__title">
                  one last thing, {userName()}
                </h2>
                <p class="onboarding-card__subtitle">
                  Sanctuary uses Claude to understand your thoughts. Paste your Anthropic API key below.
                </p>
                <div class="onboarding-card__input-group">
                  <input
                    type="password"
                    class="onboarding-card__input"
                    placeholder="sk-ant-..."
                    value={apiKeyInput()}
                    onInput={(e) => {
                      setApiKeyInput(e.currentTarget.value);
                      setApiKeyError('');
                    }}
                    onKeyDown={handleApiKeyKeyDown}
                    autofocus
                  />
                  <Show when={apiKeyError()}>
                    <p class="onboarding-card__error">{apiKeyError()}</p>
                  </Show>
                  <div class="onboarding-card__button-row">
                    <button
                      class="onboarding-card__button onboarding-card__button--secondary"
                      onClick={handleApiKeySkip}
                    >
                      skip for now
                    </button>
                    <button
                      class="onboarding-card__button"
                      disabled={apiKeyInput().trim().length === 0}
                      onClick={handleApiKeySubmit}
                    >
                      save key
                    </button>
                  </div>
                </div>
              </div>
            </Match>
          </Switch>
        </div>
      </Show>

      <Show when={!isFirstLaunch() || onboardingStep() === 'done'}>
        <span
          class="airlock__word"
          classList={{
            'airlock__word--visible': phase() >= 2 && phase() < 3,
            'airlock__word--dissolving': phase() >= 3,
          }}
        >
          Sanctuary
        </span>
      </Show>
    </div>
  );
}
