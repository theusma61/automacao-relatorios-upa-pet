import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 bg-vetaro-surface text-vetaro-ink px-4 py-3 rounded-lg shadow-lg border border-vetaro-border flex items-center gap-2.5 text-xs sm:text-sm font-medium"
    >
      <CheckCircle2 className="w-4 h-4 text-vetaro-accent shrink-0" />
      <span>{message}</span>
    </div>
  );
}
