import { createSignal, For } from 'solid-js';

interface SurveyStep {
  key: string;
  question: string;
  options: { label: string; value: string }[];
}

const STEPS: SurveyStep[] = [
  {
    key: 'organizationStyle',
    question: 'how do you prefer to organize thoughts?',
    options: [
      { label: 'visual / spatial', value: 'visual' },
      { label: 'linear / lists', value: 'linear' },
      { label: 'freeform / stream-of-consciousness', value: 'freeform' },
    ],
  },
  {
    key: 'peakTime',
    question: 'when do you think best?',
    options: [
      { label: 'morning', value: 'morning' },
      { label: 'late night', value: 'late-night' },
      { label: 'no pattern', value: 'no-pattern' },
    ],
  },
  {
    key: 'aiPreference',
    question: 'how do you feel about AI suggestions?',
    options: [
      { label: 'love them', value: 'eager' },
      { label: 'only when asked', value: 'on-demand' },
      { label: 'minimal', value: 'minimal' },
    ],
  },
];

interface PreferenceSurveyProps {
  onComplete: (answers: Record<string, string>) => void;
}

export default function PreferenceSurvey(props: PreferenceSurveyProps) {
  const [stepIndex, setStepIndex] = createSignal(0);
  const [answers, setAnswers] = createSignal<Record<string, string>>({});

  function selectOption(key: string, value: string) {
    const updated = { ...answers(), [key]: value };
    setAnswers(updated);

    if (stepIndex() < STEPS.length - 1) {
      setStepIndex(stepIndex() + 1);
    } else {
      props.onComplete(updated);
    }
  }

  const currentStep = () => STEPS[stepIndex()];

  return (
    <div class="onboarding-card">
      <p class="onboarding-card__step-indicator">
        {stepIndex() + 1} / {STEPS.length}
      </p>
      <h2 class="onboarding-card__question">{currentStep().question}</h2>
      <div class="onboarding-card__options">
        <For each={currentStep().options}>
          {(option) => (
            <button
              class="onboarding-card__option"
              onClick={() => selectOption(currentStep().key, option.value)}
            >
              {option.label}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
