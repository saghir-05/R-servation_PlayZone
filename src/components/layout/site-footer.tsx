import Link from "next/link";
import { ArrowUpRight, Instagram, Linkedin, Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/10 bg-navy-950 text-navy-200">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo variant="light" />
          <p className="max-w-xs text-sm leading-relaxed text-navy-300">
            La marketplace marocaine pour réserver un terrain de sport en quelques secondes.
            Jouez plus, organisez moins.
          </p>
          <div className="flex items-center gap-2">
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              className="grid size-9 place-items-center rounded-full border border-white/10 text-white/70 transition hover:border-pitch-500 hover:text-pitch-400"
            >
              <Instagram className="size-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              className="grid size-9 place-items-center rounded-full border border-white/10 text-white/70 transition hover:border-pitch-500 hover:text-pitch-400"
            >
              <Linkedin className="size-4" />
            </a>
          </div>
        </div>

        <FooterColumn title="Explorer">
          <FooterLink href="/fields">Tous les terrains</FooterLink>
          <FooterLink href="/fields?sport=football">Football</FooterLink>
          <FooterLink href="/fields?sport=padel">Padel</FooterLink>
          <FooterLink href="/fields?sport=tennis">Tennis</FooterLink>
          <FooterLink href="/fields?sport=futsal">Futsal</FooterLink>
        </FooterColumn>

        <FooterColumn title="Villes">
          <FooterLink href="/cities/casablanca">Casablanca</FooterLink>
          <FooterLink href="/cities/rabat">Rabat</FooterLink>
          <FooterLink href="/cities/fes">Fès</FooterLink>
          <FooterLink href="/cities/marrakech">Marrakech</FooterLink>
        </FooterColumn>

        <FooterColumn title="PlayZone">
          <FooterLink href="/owner">Devenir partenaire</FooterLink>
          <FooterLink href="/#how">Comment ça marche</FooterLink>
          <FooterLink href="/profile">Mon compte</FooterLink>
          <FooterLink href="/login">Connexion</FooterLink>
          <div className="mt-3 space-y-2 text-sm text-navy-300">
            <p className="flex items-center gap-2">
              <Mail className="size-4 text-pitch-400" /> contact@playzone.ma
            </p>
            <p className="flex items-center gap-2">
              <Phone className="size-4 text-pitch-400" /> +212 5 22 00 00 00
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="size-4 text-pitch-400" /> Casablanca, Maroc
            </p>
          </div>
        </FooterColumn>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-start justify-between gap-3 py-6 text-xs text-navy-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} PlayZone. Tous droits réservés.</p>
          <p className="text-navy-400">
            Démonstration : établissements fictifs. Paiements simulés lorsque Stripe n&apos;est pas configuré.
          </p>
          <Link href="/api/health" className="inline-flex items-center gap-1 hover:text-white">
            État du service <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-4 text-xs font-bold uppercase tracking-[0.16em] text-white">{title}</p>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="block text-sm text-navy-300 transition hover:text-pitch-400">
      {children}
    </Link>
  );
}
