/** Small play/replay control used by the animated experiment panels. */
export default function ReplayButton({ playing, onClick }: { playing: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={playing}
      className="rounded-md border border-line px-2 py-1 font-mono text-[11px] font-medium text-muted transition hover:text-fg disabled:opacity-60"
      title="Replay the animation"
    >
      {playing ? '● playing…' : '▶ replay'}
    </button>
  );
}
