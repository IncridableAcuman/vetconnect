import { Building2, ShieldCheck, Stethoscope, Store } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

const SERVICES = [
  {
    id: 'veterinarians',
    title: 'Veterinarlar',
    description:
      'Hududingizdagi tajribali veterinariya mutaxassislarini ixtisosligi va tumani bo‘yicha toping.',
    highlight: 'Tasdiqlangan mutaxassislar',
    icon: Stethoscope,
  },
  {
    id: 'pharmacies',
    title: 'Veterinariya dorixonalari',
    description:
      'Yaqin atrofdagi veterinariya dorixonalarining manzili, ish vaqti va aloqa raqamlarini ko‘ring.',
    highlight: 'Manzil va ish vaqti',
    icon: Building2,
  },
  {
    id: 'livestock',
    title: 'Chorva bozori',
    description:
      'Qoramol, qo‘y, echki, ot va boshqa chorva mollarini zoti, yoshi va narxi bo‘yicha toping yoki joylang.',
    highlight: 'Qulay e’lonlar bazasi',
    icon: Store,
  },
] as const;

export function HomePage() {
  return (
    <div>
      <section className="border-b bg-gradient-to-b from-primary/5 via-background to-background py-16 sm:py-24">
        <div className="container max-w-5xl text-center">
          <Badge className="mb-5">
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            O&apos;zbekiston chorvachilik ekotizimi
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Chorva egalari, veterinarlar va bozor uchun yagona ishonchli platforma
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            VetConnect orqali tumaningizdagi malakali veterinarni toping, veterinariya
            dorixonalarini ko&apos;ring hamda chorva oldi-sotdisini osonlashtiring.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <a href="#services">Xizmatlarni ko&apos;rish</a>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#veterinarians">Veterinarlar bo&apos;limi</a>
            </Button>
          </div>
        </div>
      </section>

      <section id="services" aria-labelledby="services-heading" className="py-16 sm:py-20">
        <div className="container">
          <div className="mb-10 max-w-2xl">
            <h2 id="services-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
              Asosiy yo&apos;nalishlar
            </h2>
            <p className="mt-2 text-muted-foreground">
              Chorvachilik xo&apos;jaliklari va xususiy egalar uchun uchta asosiy xizmat bir joyda.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {SERVICES.map((service) => {
              const Icon = service.icon;
              return (
                <Card
                  key={service.id}
                  id={service.id}
                  className="flex flex-col justify-between transition-shadow hover:shadow-md"
                >
                  <CardHeader>
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <CardTitle>{service.title}</CardTitle>
                    <CardDescription className="pt-1.5 text-sm leading-relaxed">
                      {service.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <span className="inline-flex items-center rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                      {service.highlight}
                    </span>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
