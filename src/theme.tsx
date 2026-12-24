import { useEffect } from 'react';
import type { View } from '../supabase/functions/game/engine.ts';
import { THEMES } from '../supabase/functions/game/shared.ts';
import type { Theme } from '../supabase/functions/game/types.ts';
import type { Act } from './useRoom';

const NAMES: Record<Theme, string> = { party: 'Party', christmas: 'Christmas' };
const KEY = 'game-night:theme';

/** The host's last choice, so the next session starts the same way. */
export const rememberedTheme = () => localStorage.getItem(KEY);

/** Colours the whole page, including the parts outside the game such as the menu. */
export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return undefined;
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
}

export function ThemePicker({ view, act }: { view: View; act: Act }) {
  return (
    <div className="choices" role="group" aria-label="Theme">
      <span>Theme</span>
      {THEMES.map((theme) => (
        <button
          type="button"
          key={theme}
          className={theme === view.theme ? 'chosen' : 'light'}
          aria-pressed={theme === view.theme}
          onClick={() => {
            localStorage.setItem(KEY, theme);
            act('theme', { theme });
          }}
        >
          {NAMES[theme]}
        </button>
      ))}
    </div>
  );
}

const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  fontSize: `${0.5 + ((i * 13) % 10) / 10}rem`,
  animationDuration: `${9 + ((i * 7) % 9)}s`,
  // Negative, so the snow is already falling when the screen appears.
  animationDelay: `${-((i * 11) % 18)}s`
}));

export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((style) => (
        <i key={style.left + style.animationDelay} style={style} />
      ))}
    </div>
  );
}
