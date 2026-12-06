import { Link } from 'react-router-dom';
import {
  Building2,
  Globe2,
  Info,
  Languages,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/shared/i18n';
import { env } from '@/shared/lib/env';
import { LanguageSettings } from '@/widgets/settings-dashboard';

const dateFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * `/admin/settings` — platform settings.
 *
 * No platform-settings persistence API exists yet, so the platform section is
 * strictly read-only and says so: there are no save buttons that would silently
 * discard input. The language selector is real (persisted locally by the i18n
 * provider) and the admin profile comes from the authenticated session.
 */
export function AdminSettingsPage() {
  const { user } = useAuth();
  const { language } = useI18n();

  if (!user) {
    return null;
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">Sozlamalar</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          VetConnect platformasining boshqaruv sozlamalari.
        </p>
      </header>

      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-line bg-white px-4 py-3.5"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          Platforma sozlamalarini saqlash uchun backend API hali mavjud emas, shuning uchun
          ular faqat o&apos;qish rejimida ko&apos;rsatilgan. Admin profili joriy sessiyadan,
          interfeys tili esa ilovaning haqiqiy i18n sozlamasidan olinadi.
        </p>
      </div>

      <Section
        title="Platforma"
        description="Umumiy platforma ma'lumotlari."
        icon={Building2}
        badge={<ReadOnlyBadge />}
      >
        <dl className="divide-y divide-line">
          <Row icon={Building2} label="Platforma nomi" value={env.appName} />
          <Row
            icon={Info}
            label="Tavsif"
            value="Veterinariya xizmatlari, dorixonalar va chorva e'lonlari platformasi."
          />
          <Row
            icon={Globe2}
            label="Standart til"
            value={language === 'uz' ? "O'zbekcha (uz)" : language === 'ru' ? 'Русский (ru)' : 'English (en)'}
          />
          <Row icon={Globe2} label="Vaqt mintaqasi" value={timeZone} />
          <Row
            icon={ShieldCheck}
            label="Ro'yxatdan o'tish va moderatsiya"
            value="Joriy qoidalar backend konfiguratsiyasida boshqariladi — bu sahifadan o'zgartirilmaydi."
          />
        </dl>
      </Section>

      <Section
        title="Admin profili"
        description="Joriy administrator sessiyasining ma'lumotlari."
        icon={UserRound}
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[11px] font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {user.roles.join(' · ')}
          </span>
        }
      >
        <dl className="divide-y divide-line">
          <Row
            icon={UserRound}
            label="Foydalanuvchi"
            value={`${user.firstName} ${user.lastName}`.trim()}
          />
          <Row icon={Phone} label="Telefon" value={user.phoneNumber} />
          <Row icon={Mail} label="Email" value={user.email ?? '—'} />
          <Row
            icon={ShieldCheck}
            label="Holat"
            value={user.accountStatus === 'ACTIVE' ? 'Faol' : 'Bloklangan'}
          />
          <Row
            icon={Globe2}
            label="Ro'yxatdan o'tgan sana"
            value={dateFormatter.format(new Date(user.createdAt))}
          />
        </dl>
        <p className="mt-4 text-[12px] text-muted-foreground">
          Profil ma&apos;lumotlarini o&apos;zgartirish uchun{' '}
          <Link to="/profile/edit" className="font-semibold text-primary underline-offset-2 hover:underline">
            profilni tahrirlash
          </Link>{' '}
          sahifasidan foydalaning.
        </p>
      </Section>

      <Section
        title="Interfeys tili"
        description="Tanlov darhol qo'llaniladi va brauzerda saqlanadi."
        icon={Languages}
      >
        <LanguageSettings />
      </Section>
    </div>
  );
}

function ReadOnlyBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-[#4c5a51]">
      Faqat o&apos;qish
    </span>
  );
}

function Section({
  title,
  description,
  icon: Icon,
  badge,
  children,
}: {
  title: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold leading-tight tracking-tight text-ink">{title}</h2>
            {description ? (
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <dt className="flex items-center gap-2 text-[12.5px] font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="min-w-0 text-[13px] font-semibold text-ink sm:text-right">{value}</dd>
    </div>
  );
}
