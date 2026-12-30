import React from 'react';

const STEPS = [
  { num: 1, label: 'Step 1: Describe Symptoms' },
  { num: 2, label: 'Step 2: AI Specialist Match' },
  { num: 3, label: 'Step 3: Book Doctor' },
];

export default function Stepper({ activeStep = 1 }) {
  return (
    <div className="stepper" role="navigation" aria-label="Care workflow steps">
      {STEPS.map((step) => {
        const isDone = step.num < activeStep;
        const isActive = step.num === activeStep;
        return (
          <div
            key={step.num}
            className={`stepper-item ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
          >
            {isDone ? '✓ ' : ''}
            {step.label}
            {isActive ? ' [Active]' : ''}
          </div>
        );
      })}
    </div>
  );
}
