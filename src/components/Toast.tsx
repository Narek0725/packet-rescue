interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 toast">
      <div className="rounded-full border border-emerald-900/10 bg-[#163834] px-4 py-2 text-xs text-[#f7f6f2] shadow-lg">
        {message}
      </div>
    </div>
  );
}
