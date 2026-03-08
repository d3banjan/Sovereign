import { createSignal } from 'solid-js';

interface NamePromptProps {
  onSubmit: (name: string) => void;
}

export default function NamePrompt(props: NamePromptProps) {
  const [name, setName] = createSignal('');

  function handleSubmit() {
    const trimmed = name().trim();
    if (trimmed.length === 0) return;
    props.onSubmit(trimmed);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  }

  return (
    <div class="onboarding-card">
      <h1 class="onboarding-card__title">welcome to sanctuary</h1>
      <p class="onboarding-card__subtitle">
        a space shaped around how you think
      </p>
      <div class="onboarding-card__input-group">
        <input
          type="text"
          class="onboarding-card__input"
          placeholder="what should we call you?"
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
          onKeyDown={handleKeyDown}
          autofocus
        />
        <button
          class="onboarding-card__button"
          disabled={name().trim().length === 0}
          onClick={handleSubmit}
        >
          continue
        </button>
      </div>
    </div>
  );
}
