import React from 'react';

/** The start-button artwork as a button, used on the menu card and the game overlay. */
export const StartButton: React.FC<{ onClick: () => void; className?: string }> = ({
  onClick,
  className = 'w-full',
}) => (
  <button
    onClick={onClick}
    aria-label="Započni igru"
    className={`${className} s2s-focus transition-transform duration-200 hover:-translate-y-0.5 hover:rotate-[-2deg] hover:[filter:drop-shadow(4px_4px_0_#FFD720)] active:translate-y-0.5`}
  >
    <img
      src={`${import.meta.env.BASE_URL}ui/start-button.svg`}
      alt="Započni igru"
      className="w-full h-auto block"
      draggable={false}
    />
  </button>
);
