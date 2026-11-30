import React, { useState } from 'react';
import { Cloud, KeyRound, Lock, RefreshCw, X } from 'lucide-react';

interface WorkspaceModalProps {
  currentWorkspaceId: string | null;
  upstashConfigured: boolean;
  missingEnvVars?: string[];
  storageStatusError?: string | null;
  localCampaignCount: number;
  onRecheckConnection: () => Promise<boolean>;
  onConnect: (params: {
    workspaceId: string;
    passcode: string;
    uploadLocalOnCreate: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  currentWorkspaceId,
  upstashConfigured,
  missingEnvVars = [],
  storageStatusError = null,
  localCampaignCount,
  onRecheckConnection,
  onConnect,
  onClose,
}) => {
  const [workspaceId, setWorkspaceId] = useState(
    currentWorkspaceId ?? ''
  );
  const [passcode, setPasscode] = useState('');
  const [uploadLocalOnCreate, setUploadLocalOnCreate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = workspaceId.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{2,47}$/.test(cleaned)) {
      setError(
        'Use 3–48 characters: lowercase letters, numbers, hyphens, or underscores.'
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await onConnect({
      workspaceId: cleaned,
      passcode: passcode.trim(),
      uploadLocalOnCreate,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not open workspace.');
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl bg-[#171C26] border border-[#2A3346] p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
              <Cloud className="w-4 h-4" />
              <span>DM Workspace Sync · Upstash Redis</span>
            </div>
            <h2
              id="workspace-modal-title"
              className="font-[Cinzel] text-lg font-bold text-[#F8FAFC]"
            >
              Open or Create DM Workspace
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace dialog"
            className="p-1.5 rounded text-[#94A3B8] hover:text-white hover:bg-[#232B3B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#94A3B8] leading-relaxed">
          Enter the same <strong className="text-[#E2E8F0]">Workspace Code</strong> on any computer to load your saved campaigns, maps, and active session from Upstash Redis.
        </p>

        {!upstashConfigured && (
          <div className="p-3 rounded-lg bg-[#10141C] border border-amber-500/40 text-xs text-amber-200 leading-relaxed space-y-2">
            <div>
              {storageStatusError ? (
                <span>
                  Upstash API check failed: <code>{storageStatusError}</code>.
                </span>
              ) : (
                <span>
                  Missing in this runtime:{' '}
                  <code>
                    {missingEnvVars.length > 0
                      ? missingEnvVars.join(', ')
                      : 'KV_REST_API_URL / KV_REST_API_TOKEN'}
                  </code>
                  . Add them in your hosting Env Vars (Vercel or AI Studio Secrets) to enable cloud saving.
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={rechecking}
              onClick={async () => {
                setRechecking(true);
                await onRecheckConnection();
                setRechecking(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#222A3A] hover:bg-[#2C364B] text-[11px] font-medium text-[#E2E8F0] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${rechecking ? 'animate-spin' : ''}`} />
              <span>{rechecking ? 'Checking…' : 'Re-check Upstash Connection'}</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="ws-code-input"
              className="block text-[11px] font-medium text-[#8A94A6] mb-1"
            >
              DM Workspace Code
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-[#6E7A91] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="ws-code-input"
                type="text"
                autoFocus
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                placeholder="e.g. friday-dnd-table"
                className="w-full bg-[#10141C] border border-[#293245] rounded-md pl-9 pr-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ws-passcode-input"
              className="block text-[11px] font-medium text-[#8A94A6] mb-1"
            >
              Workspace Passcode (optional for new, required if locked)
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-[#6E7A91] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="ws-passcode-input"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Optional passcode"
                className="w-full bg-[#10141C] border border-[#293245] rounded-md pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {localCampaignCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={uploadLocalOnCreate}
                onChange={(e) => setUploadLocalOnCreate(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
              <span>
                Upload my {localCampaignCount} local {localCampaignCount === 1 ? 'campaign' : 'campaigns'} if creating a brand-new workspace
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-md bg-[#10141C] border border-[#293245] hover:border-[#3B4863] text-xs font-medium text-[#CBD5E1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue Locally
            </button>
            <button
              type="submit"
              disabled={submitting || !upstashConfigured}
              className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#11151C] text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            >
              {submitting ? 'Connecting…' : 'Open DM Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
