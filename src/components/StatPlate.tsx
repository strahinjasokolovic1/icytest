import React from 'react';
import { FitText } from './FitText';

interface StatPlateProps {
  label: string;
  value: React.ReactNode;
  /** small lucide icon shown next to the label */
  icon?: React.ReactNode;
  /** extra classes on the outer .s2s-plate (tilt, shadow colour, …) */
  plateClassName?: string;
  /** extra classes on the .s2s-plate-in (padding, colours, …) */
  innerClassName?: string;
  labelClassName?: string;
  valueClassName?: string;
}

/** A tilted plate with a small uppercase caption above a big value. */
export const StatPlate: React.FC<StatPlateProps> = ({
  label,
  value,
  icon,
  plateClassName = 's2s-plate--y s2s-tilt-a',
  innerClassName = 'p-2.5 text-center',
  labelClassName = 'text-[10px] text-s2s-blue',
  valueClassName = 'text-lg',
}) => (
  <div className={`s2s-plate min-w-0 ${plateClassName}`}>
    <div className={`s2s-plate-in ${innerClassName}`}>
      <span
        className={`${labelClassName} font-display font-black uppercase tracking-wider flex items-center justify-center gap-1`}
      >
        {icon}
        {label}
      </span>
      <FitText className={`${valueClassName} font-display font-black leading-tight mt-0.5`}>{value}</FitText>
    </div>
  </div>
);
