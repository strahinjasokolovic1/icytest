import type { Platform, WallSide } from './types';

export type GameEvent =
  | { type: 'jump'; superJump: boolean; speedAbs: number; comboCount: number; withParticles: boolean }
  | {
      type: 'wallHit';
      side: WallSide;
      x: number;
      y: number;
      comboCount: number;
      scoreAdded: number;
      label: string;
      scored: boolean;
    }
  | { type: 'comboIncrease'; comboCount: number }
  | { type: 'comboReset' }
  | { type: 'landing'; platform: Platform; floorsJumped: number }
  | { type: 'rocket'; x: number; y: number }
  | { type: 'spring'; x: number; y: number }
  | { type: 'vanish'; x: number; y: number; width: number }
  | { type: 'crumble'; x: number; y: number }
  | { type: 'platformBreak' }
  | { type: 'death' };

export function createEventQueue() {
  const events: GameEvent[] = [];
  return {
    events,
    push(event: GameEvent) {
      events.push(event);
    },
    drain(): GameEvent[] {
      return events.splice(0, events.length);
    },
  };
}
