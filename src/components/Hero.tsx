export function Hero() {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-1">
      <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-950">
        Open the page. The changed byte is already on screen.
      </h1>
      <p className="hidden sm:block text-sm text-slate-600">
        LED lights are loaded. Byte [2] is the brightness change, and the checksum is found in this
        browser.
      </p>
    </section>
  );
}
