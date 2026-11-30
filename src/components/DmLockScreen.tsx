import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Shield } from 'lucide-react';

interface DmLockScreenProps {
  campaignName?: string;
  onUnlock: (password: string) => Promise<boolean>;
  onSwitchToPlayerView: () => void;
}

export const DmLockScreen: React.FC<DmLockScreenProps> = ({
  campaignName,
  onUnlock,
  onSwitchToPlayerView,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Enter your DM password to unlock.');
      return;
    }
    setChecking(true);
    setError(null);
    const ok = await onUnlock(password);
    setChecking(false);
    if (!ok) {
      setError('Incorrect DM password.');
      setPassword('');
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 bg-[#11151C]">
      <div className="w-full max-w-sm rounded-xl bg-[#171C26] border border-[#272F3F] p-6 space-y-5 shadow-2xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-amber-400">
            <Lock className="w-4 h-4" />
            <span className="text-xs font-semibold">
              {campaignName ? `DM Studio Locked · ${campaignName}` : 'DM Studio Locked'}
            </span>
          </div>
          <h1 className="font-[Cinzel] text-xl font-bold text-[#F8FAFC]">
            Dungeon Master Access
          </h1>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Enter the DM password to edit maps, view hidden traps, and control Fog of War.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="dm-unlock-password"
              className="block text-[11px] font-medium text-[#8A94A6] mb-1"
            >
              DM Password
            </label>
            <div className="relative">
              <input
                id="dm-unlock-password"
                type={showPassword ? 'text' : 'password'}
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full bg-[#10141C] border border-[#293245] rounded-md pl-3 pr-9 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A94A6] hover:text-white cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            <span>{checking ? 'Verifying…' : 'Unlock DM View'}</span>
          </button>
        </form>

        <div className="pt-3 border-t border-[#252D3D]">
          <button
            type="button"
            onClick={onSwitchToPlayerView}
            className="w-full px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs font-medium text-[#CBD5E1] transition-colors cursor-pointer"
          >
            Open Player View Instead
          </button>
        </div>
      </div>
    </div>
  );
};
