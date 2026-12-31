const FAQS = [
  {
    q: 'What is a packet?',
    a: 'A packet is one message from a gadget, written as bytes. AA 03 80 00 55 7C is six bytes. Packet Rescue lines those messages up so you can see which byte changed.',
  },
  {
    q: 'What do the colors mean?',
    a: 'Gray stayed the same. Amber changed between Action A and Action B, so it is often the command or sensor value. Cyan usually counts up every message. Violet is often the checksum at the end.',
  },
  {
    q: 'What is a checksum or CRC?',
    a: 'It is a safety number computed from the other bytes. If a message is damaged, the checksum will not match. Packet Rescue tries common formulas and highlights the ones that fit every frame.',
  },
  {
    q: 'Do I need hardware to try this?',
    a: 'No. Four built-in samples are already loaded. Paste your own hex later, or connect a Serial or BLE device in Chrome or Edge when you are ready.',
  },
  {
    q: 'Does my capture leave the browser?',
    a: 'No. Parsing, diffing, checksum search, live capture, and remote export all run locally. There is no backend, no API key, and no analytics.',
  },
  {
    q: 'What can I do after I understand the bytes?',
    a: 'Inspect 1, 2, or 4 bytes for endianness and scaling, copy lab notes, then prefill the remote builder and download remote.html. That file can send the same packets to a real device.',
  },
];

export function Faq() {
  return (
    <section id="faq" className="reveal max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-5">
      <div className="text-center space-y-2">
        <h2 className="text-2xl sm:text-3xl tracking-tight text-slate-950">Questions beginners and enthusiasts both ask</h2>
        <p className="text-sm sm:text-base text-slate-600">
          Plain answers first. The workbench above still shows the exact offsets and formulas.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FAQS.map((item) => (
          <article key={item.q} className="faq-item rounded-3xl border border-slate-200 bg-white/80 p-5">
            <h3 className="text-base font-semibold text-slate-950">{item.q}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">{item.a}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
