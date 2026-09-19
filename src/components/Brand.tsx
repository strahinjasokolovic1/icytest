import React from 'react';

const TWO_STYLE: React.CSSProperties = {
  color: '#FFD720',
};

/** Renders text, turning the "2" in every "S2S" yellow. */
export const Brand: React.FC<{ children: string }> = ({ children }) => (
  <>
    {children.split(/(S2S)/g).map((part, i) =>
      part === 'S2S' ? (
        <React.Fragment key={i}>
          S<span style={TWO_STYLE}>2</span>S
        </React.Fragment>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    )}
  </>
);
