import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 lg:block">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-45"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1600&q=80')",
          }}
        />
        <div className="absolute inset-0 hero-mesh opacity-90" />
        <div className="pitch-lines absolute inset-0" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12">
          <Logo variant="light" />
          <div className="max-w-md">
            <p className="mb-4 inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-pitch-300 backdrop-blur">
              La réservation sportive, sans friction
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.08] text-white">
              Votre prochain match commence ici.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-navy-200">
              Des dizaines de terrains vérifiés à Casablanca, Rabat, Fès et Marrakech. Disponibilités
              en temps réel, paiement sécurisé, confirmation immédiate.
            </p>
            <div className="mt-8 flex items-center gap-6 text-sm text-white/80">
              <div>
                <p className="text-2xl font-extrabold text-white">16</p>
                <p className="text-xs uppercase tracking-wide text-white/50">terrains</p>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <p className="text-2xl font-extrabold text-white">4</p>
                <p className="text-xs uppercase tracking-wide text-white/50">villes</p>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <p className="text-2xl font-extrabold text-white">4.8/5</p>
                <p className="text-xs uppercase tracking-wide text-white/50">satisfaction</p>
              </div>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-white/45">
            Environnement de démonstration — établissements et paiements fictifs.
          </p>
        </div>
      </aside>

      <main id="main-content" className="flex flex-col">
        <div className="flex items-center justify-between border-b border-navy-100 px-6 py-4 lg:hidden">
          <Logo />
          <span className="text-xs font-semibold text-navy-400">Démonstration</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}
