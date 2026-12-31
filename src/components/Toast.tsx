interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 toast">
      <div className="rounded-full border border-emerald-400/40 bg-slate-950/90 px-4 py-2 text-xs text-emerald-200 shadow-lg shadow-emerald-500/10">
        {message}
      </div>
    </div>
  );
}
