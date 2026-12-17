import React from 'react';
import { GigEmployerForm } from './GigEmployerForm';
import { PartFullTimeEmployerForm } from './PartFullTimeEmployerForm';

export function PostJobScreen({ onDone, onBack, editingJob = null }) {
  const selectedSubOption = typeof window !== 'undefined' ? localStorage.getItem('selectedSubOption') : null;

  if (editingJob) {
    if (editingJob.type === 'gig') {
      return <GigEmployerForm editingJob={editingJob} onDone={onDone} onComplete={onDone} onBack={onBack} />;
    }
    return <PartFullTimeEmployerForm editingJob={editingJob} onDone={onDone} onComplete={onDone} onBack={onBack} />;
  }

  if (selectedSubOption === 'HIRE_FULL_TIME') {
    return <PartFullTimeEmployerForm onDone={onDone} onComplete={onDone} onBack={onBack} />;
  }

  return <GigEmployerForm onDone={onDone} onComplete={onDone} onBack={onBack} />;
}
