import React from 'react';
import { GigEmployerForm } from './GigEmployerForm';
import { PartFullTimeEmployerForm } from './PartFullTimeEmployerForm';

export function EmployerRegisterScreen({ onComplete, onBack }) {
  const selectedSubOption = typeof window !== 'undefined' ? localStorage.getItem('selectedSubOption') : null;
  const isFullTime = selectedSubOption === 'HIRE_FULL_TIME';

  // If HIRE_FULL_TIME was chosen on Page 4, render the 9-field Part/Full Time Employer form
  if (isFullTime) {
    return <PartFullTimeEmployerForm onComplete={onComplete} onBack={onBack} />;
  }

  // Default & HIRE_GIG: Render the Gig Employer form (unchanged)
  return <GigEmployerForm onComplete={onComplete} onBack={onBack} />;
}
