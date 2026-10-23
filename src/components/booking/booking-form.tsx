"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BadgeCheck,
  CreditCard,
  Landmark,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form-controls";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

type Props = {
  fieldId: string;
  date: string;
  start: string;
  duration: number;
  field: {
    name: string;
    facilityName: string;
    city: string;
    address: string;
    coverImage: string | null;
    sport: string;
    timezone: string;
  };
  user: { name: string; email: string; phone: string | null };
  initial: {
    subtotalCents: number;
    discountCents: number;
    totalCents: number;
    currency: string;
    startLabel: string;
    endLabel: string;
    dateLabel: string;
    isPeak: boolean;
  };
  policy: {
    depositPercent: number;
    requireDepositOnline: boolean;
    allowPayAtVenue: boolean;
    cancellationHours: number;
  };
};

type QuoteResponse = {
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  coupon: { code: string; type: string } | null;
  couponMessage: string | null;
  error?: string;
};

export function BookingForm({ fieldId, date, start, duration, field, user, initial, policy }: Props) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState(user.name);
  const [customerEmail, setCustomerEmail] = useState(user.email);
  const [customerPhone, setCustomerPhone] = useState(user.phone ?? "");
  const [notes, setNotes] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponState, setCouponState] = useState<{ code: string; message: string } | null>(null);
  const [totals, setTotals] = useState({
    subtotalCents: initial.subtotalCents,
    discountCents: initial.discountCents,
    totalCents: initial.totalCents,
    currency: initial.currency,
  });
  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "VENUE">("ONLINE");
  const [acceptRules, setAcceptRules] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const depositOnline = policy.depositPercent > 0 && policy.requireDepositOnline;
  const payNowCents = useMemo(() => {
    if (paymentMethod === "VENUE" && !depositOnline) return 0;
    if (depositOnline) return Math.max(1, Math.round((totals.totalCents * policy.depositPercent) / 100));
    return totals.totalCents;
  }, [paymentMethod, depositOnline, policy.depositPercent, totals.totalCents]);
  const payLaterCents = Math.max(0, totals.totalCents - payNowCents);

  async function applyCoupon() {
    const code = couponCode.trim();
    if (!code) {
      setCouponState(null);
      setTotals({
        subtotalCents: initial.subtotalCents,
        discountCents: initial.discountCents,
        totalCents: initial.totalCents,
        currency: initial.currency,
      });
      return;
    }

    setCouponLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/quote?fieldId=${encodeURIComponent(fieldId)}&date=${date}&start=${start}&duration=${duration}&coupon=${encodeURIComponent(code)}`,
        { cache: "no-store" },
      );
      const json = (await response.json()) as QuoteResponse;
      if (!response.ok) throw new Error(json.error ?? "Code promo invalide.");
      setTotals({
        subtotalCents: json.subtotalCents,
        discountCents: json.discountCents,
        totalCents: json.totalCents,
        currency: json.currency,
      });
      setCouponState(
        json.coupon
          ? { code: json.coupon.code, message: json.couponMessage ?? "Code promo appliqué." }
          : { code: code.toUpperCase(), message: "Code promo appliqué." },
      );
    } catch (caught) {
      setCouponState(null);
      setError(caught instanceof Error ? caught.message : "Code promo invalide.");
    } finally {
      setCouponLoading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!acceptRules) {
      setError("Vous devez accepter les règles de l'établissement.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldId,
          date,
          startTime: start,
          durationMinutes: duration,
          customerName,
          customerEmail,
          customerPhone,
          notes: notes || undefined,
          couponCode: couponState?.code ?? undefined,
          paymentMethod,
          acceptRules: true,
        }),
      });

      const json = (await response.json()) as {
        reference?: string;
        checkoutUrl?: string | null;
        error?: string;
      };

      if (response.status === 401) {
        router.push(`/login?callbackUrl=${encodeURIComponent(`/booking/${fieldId}?date=${date}&start=${start}&duration=${duration}`)}`);
        return;
      }
      if (!response.ok || !json.reference) throw new Error(json.error ?? "Réservation impossible.");

      if (json.checkoutUrl) {
        window.location.href = json.checkoutUrl;
        return;
      }
      router.push(`/booking/confirmation/${json.reference}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Réservation impossible.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="space-y-5">
        <section className="surface p-5 sm:p-6">
          <h2 className="text-lg font-bold text-navy-900">Vos informations</h2>
          <p className="mt-1 text-sm text-navy-500">
            La réservation sera associée à votre compte PlayZone.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Nom complet" htmlFor="customerName">
              <Input
                id="customerName"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                required
                minLength={2}
                autoComplete="name"
              />
            </Field>
            <Field label="Téléphone" htmlFor="customerPhone">
              <Input
                id="customerPhone"
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                required
                placeholder="+212 6 00 00 00 00"
                autoComplete="tel"
              />
            </Field>
            <Field label="E-mail" htmlFor="customerEmail" className="sm:col-span-2">
              <Input
                id="customerEmail"
                type="email"
                value={customerEmail}
                onChange={(event) => setCustomerEmail(event.target.value)}
                required
                autoComplete="email"
              />
            </Field>
            <Field label="Notes pour l'établissement (optionnel)" htmlFor="notes" className="sm:col-span-2">
              <Textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                placeholder="Nombre de joueurs, besoin de matériel, arrivée tardive…"
              />
            </Field>
          </div>
        </section>

        <section className="surface p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Tag className="size-4 text-navy-400" aria-hidden />
            <h2 className="text-lg font-bold text-navy-900">Code promo</h2>
          </div>
          <p className="mt-1 text-sm text-navy-500">Essayez <strong>WELCOME10</strong> ou <strong>PADEL50</strong>.</p>
          <div className="mt-3 flex gap-2">
            <Input
              value={couponCode}
              onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
              placeholder="CODE PROMO"
              className="uppercase"
              aria-label="Code promo"
            />
            <Button type="button" variant="outline" onClick={applyCoupon} disabled={couponLoading}>
              {couponLoading ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Appliquer
            </Button>
          </div>
          {couponState ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-pitch-700">
              <BadgeCheck className="size-3.5" aria-hidden /> {couponState.code} — {couponState.message}
            </p>
          ) : null}
        </section>

        <section className="surface p-5 sm:p-6">
          <h2 className="text-lg font-bold text-navy-900">Paiement</h2>
          <p className="mt-1 text-sm text-navy-500">
            Paiement traité par le prestataire configuré. En mode démonstration, aucun argent réel n&apos;est débité.
          </p>
          <div className="mt-4 space-y-2.5">
            <PaymentOption
              selected={paymentMethod === "ONLINE"}
              onSelect={() => setPaymentMethod("ONLINE")}
              icon={<CreditCard className="size-5" />}
              title="Payer en ligne maintenant"
              description={
                depositOnline
                  ? `Acompte de ${policy.depositPercent} % (${formatCents(payNowCents, totals.currency)}) — solde sur place.`
                  : `Paiement immédiat de ${formatCents(totals.totalCents, totals.currency)}.`
              }
              badge="Sécurisé"
            />
            {policy.allowPayAtVenue ? (
              <PaymentOption
                selected={paymentMethod === "VENUE"}
                onSelect={() => setPaymentMethod("VENUE")}
                icon={<Landmark className="size-5" />}
                title="Payer sur place"
                description={
                  depositOnline
                    ? `Acompte de ${policy.depositPercent} % en ligne (${formatCents(payNowCents, totals.currency)}), solde à l'arrivée.`
                    : `Aucun paiement en ligne. Réglez ${formatCents(totals.totalCents, totals.currency)} à l'établissement.`
                }
                badge={depositOnline ? "Acompte requis" : "Sur place"}
              />
            ) : null}
          </div>

          <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-navy-100 bg-navy-50/50 p-3.5 text-sm text-navy-600">
            <input
              type="checkbox"
              checked={acceptRules}
              onChange={(event) => setAcceptRules(event.target.checked)}
              className="mt-0.5 size-4 rounded border-navy-300 accent-pitch-600"
              required
            />
            <span>
              J&apos;accepte les règles de l&apos;établissement et la politique d&apos;annulation
              ({policy.cancellationHours} h avant le créneau). Je confirme que les informations fournies sont exactes.
            </span>
          </label>

          {error ? (
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          ) : null}
        </section>
      </div>

      <aside className="surface overflow-hidden lg:sticky lg:top-24">
        <div className="relative h-36 bg-navy-100">
          {field.coverImage ? (
            <Image src={field.coverImage} alt={field.name} fill sizes="380px" className="object-cover" />
          ) : (
            <div className="hero-mesh h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 to-transparent" />
          <div className="absolute inset-x-4 bottom-3">
            <Badge variant="dark">{field.sport}</Badge>
            <h2 className="mt-1 text-base font-bold text-white">{field.name}</h2>
            <p className="text-[11px] text-white/60">
              {field.facilityName} · {field.city}
            </p>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl bg-navy-50 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Votre créneau</p>
            <p className="mt-1 text-sm font-bold text-navy-900">{initial.dateLabel}</p>
            <p className="text-sm text-navy-600">
              {initial.startLabel} – {initial.endLabel} · {duration >= 60 ? `${duration / 60} h` : `${duration} min`}
              {initial.isPeak ? <span className="ms-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">Pointe</span> : null}
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <Row label="Sous-total" value={formatCents(totals.subtotalCents, totals.currency)} />
            {totals.discountCents > 0 ? (
              <Row label="Réduction" value={`− ${formatCents(totals.discountCents, totals.currency)}`} tone="green" />
            ) : null}
            <div className="border-t border-navy-100 pt-2">
              <Row label="Total" value={formatCents(totals.totalCents, totals.currency)} strong />
            </div>
            <Row label="À payer maintenant" value={payNowCents > 0 ? formatCents(payNowCents, totals.currency) : "0 MAD"} />
            {payLaterCents > 0 ? (
              <Row label="Solde sur place" value={formatCents(payLaterCents, totals.currency)} />
            ) : null}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden /> Traitement…
              </>
            ) : (
              <>
                <LockKeyhole className="size-4" aria-hidden /> Confirmer la réservation
              </>
            )}
          </Button>

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-navy-400">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-pitch-600" aria-hidden />
            Le prix et la disponibilité sont vérifiés côté serveur au moment de la confirmation.
          </p>
        </div>
      </aside>
    </form>
  );
}

function PaymentOption({
  selected,
  onSelect,
  icon,
  title,
  description,
  badge,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  description: string;
  badge: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border p-4 text-start transition",
        selected ? "border-pitch-500 bg-pitch-50/60 ring-1 ring-pitch-500/30" : "border-navy-200 bg-white hover:border-navy-300",
      )}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", selected ? "bg-pitch-500 text-navy-950" : "bg-navy-50 text-navy-500")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-navy-900">{title}</span>
          <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-navy-600">{badge}</span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-navy-500">{description}</span>
      </span>
    </button>
  );
}

function Row({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: "green";
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={strong ? "font-bold text-navy-900" : "text-navy-500"}>{label}</span>
      <span
        className={cn(
          strong ? "text-base font-extrabold text-navy-900" : "font-semibold text-navy-800",
          tone === "green" && "text-pitch-700",
        )}
      >
        {value}
      </span>
    </div>
  );
}
