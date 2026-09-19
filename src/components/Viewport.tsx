import React from 'react';
import type { FitViewport } from '../lib/useFitViewport';

/**
 * Fixed full-screen shell. On desktop screens (and when the browser is zoomed out) the
 * children live in a virtual viewport that is scaled to fit, so the whole UI always fits
 * the screen without scrolling. On phones/small screens it is a plain 1:1 shell.
 * The same element structure is kept in both modes so children are never remounted.
 */
export const Viewport: React.FC<{ fit: FitViewport; children: React.ReactNode }> = ({ fit, children }) => (
  <div className="fixed inset-0 overflow-hidden bg-s2s-blue">
    <div
      className="relative"
      style={
        fit.scaled
          ? {
              width: fit.width,
              height: fit.height,
              transform: `scale(${fit.scale})`,
              transformOrigin: '0 0',
            }
          : { width: '100%', height: '100%' }
      }
    >
      {children}
    </div>
  </div>
);
