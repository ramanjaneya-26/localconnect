import React from 'react';
import { BookServiceForm } from './BookServiceForm';

export function RequestServiceScreen({ provider, onDone, onBack }) {
  return (
    <BookServiceForm
      provider={provider}
      onDone={onDone}
      onComplete={onDone}
      onBack={onBack}
    />
  );
}
