import React from 'react';
import { BookServiceForm } from './BookServiceForm';
import { useAuth } from '../../context/AuthContext';

export function CustomerRegisterScreen({ onComplete, onBack }) {
  const { registerRole } = useAuth();

  const handleComplete = async () => {
    try {
      await registerRole('CUSTOMER', {
        registeredAt: new Date().toISOString()
      });
    } catch (e) {
      // ignore if already registered
    }
    if (onComplete) onComplete();
  };

  return (
    <BookServiceForm
      onComplete={handleComplete}
      onDone={handleComplete}
      onBack={onBack}
    />
  );
}
