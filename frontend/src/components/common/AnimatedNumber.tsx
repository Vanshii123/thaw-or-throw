import React from 'react';

interface AnimatedNumberProps {
  value: number;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({ value }) => {
  return (
    <span
      className="kpi-number"
      style={{ '--kpi-target': value } as React.CSSProperties & { '--kpi-target': number }}
      aria-label={value.toLocaleString()}
    >
      {value.toLocaleString()}
    </span>
  );
};
