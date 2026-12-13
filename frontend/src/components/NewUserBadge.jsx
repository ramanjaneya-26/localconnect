import React from 'react';

export function isNewUserByCount(completedCount) {
  return Number(completedCount || 0) < 15;
}

export function NewUserBadge({ completedCount = 0, isNewUser, showTrusted = true, compact = false }) {
  const count = Math.max(0, Number(completedCount || 0));
  const resolvedIsNew = typeof isNewUser === 'boolean' ? isNewUser : count < 15;

  if (resolvedIsNew) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-black whitespace-nowrap ${
          compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-0.5'
        }`}
      >
        🆕 NEW USER • {count}/15{compact ? '' : ' works'}
      </span>
    );
  }

  if (!showTrusted) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-black whitespace-nowrap ${
        compact ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-0.5'
      }`}
    >
      ✅ {count} Works Completed
    </span>
  );
}
