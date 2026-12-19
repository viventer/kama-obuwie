import Link from "next/link";
import LinkText from "@/components/admin/LinkText";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { companyData, returnsAddress } from "@/lib/constants";

const mail = (
  <LinkText href={`mailto:${companyData.email}`}>{companyData.email}</LinkText>
);

export default function ReturnsPage() {
  return (
    <section>
      <SubpageHeading text="Zwroty" />
      <p className="text-lg">
        Zwrot zgłosisz w ciągu <span className="font-medium">30 dni</span> od
        odebrania zamówienia. Potem masz{" "}
        <span className="font-medium">14 dni</span> na nadanie paczki. Zwrot
        przez Paczkomat jest{" "}
        <span className="underline decoration-2 decoration-success font-bold">
          darmowy
        </span>
        .
      </p>

      <ol className="list-decimal list-inside space-y-2 mt-4">
        <li>
          <span className="font-medium">Zaznacz buty, które zwracasz.</span> Od
          razu dostaniesz kod nadania.
        </li>
        <li>
          <span className="font-medium">Napisz kod na paczce.</span> Nie
          potrzebujesz drukarki.
        </li>
        <li>
          <span className="font-medium">
            Nadaj paczkę w dowolnym Paczkomacie.
          </span>{" "}
          Pieniądze oddamy, gdy buty do nas wrócą.
        </li>
      </ol>

      <Button variant={"important"} className="mt-4" asChild>
        <Link href="/info/returns/form">Zgłoś zwrot</Link>
      </Button>

      <section className="space-y-6 mt-8">
        <h2 className="text-xl font-medium">Częste pytania</h2>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Kiedy dostanę pieniądze?</h3>
          </CardHeader>
          <CardContent>
            Zwykle w ciągu <span className="font-medium">24 godzin</span> od
            chwili, gdy paczka do nas dotrze. Na koncie mogą pojawić się po
            kilku dniach roboczych.
          </CardContent>
        </Card>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Czy oddacie koszt dostawy?</h3>
          </CardHeader>
          <CardContent>
            Tak, jeśli zwracasz całe zamówienie. Przy zwrocie części oddajemy
            cenę zwróconych butów.
          </CardContent>
        </Card>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Nie mam już kodu nadania. Co zrobić?</h3>
          </CardHeader>
          <CardContent>
            Podaj numer zamówienia i e-mail tak samo jak przy zgłoszeniu.
            Pokażemy kod jeszcze raz.
          </CardContent>
        </Card>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Buty mają wadę. Co zrobić?</h3>
          </CardHeader>
          <CardContent>
            Możesz je zwrócić albo złożyć{" "}
            <LinkText href="/info/complaints">reklamację</LinkText>.
          </CardContent>
        </Card>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Buty są z Allegro. Gdzie zgłosić zwrot?</h3>
          </CardHeader>
          <CardContent>
            W Allegro, w szczegółach zakupu. Tutaj zwrócisz buty kupione na
            kama-obuwie.pl.
          </CardContent>
        </Card>

        <Card className="gap-0">
          <CardHeader className="font-bold text-lg">
            <h3>Czy mogę wysłać paczkę inaczej?</h3>
          </CardHeader>
          <CardContent>
            Tak, na adres do zwrotów podany poniżej. Wtedy płacisz za wysyłkę.
            Nie przyjmujemy paczek za pobraniem.
          </CardContent>
        </Card>
      </section>

      <Card className="gap-2 mt-8">
        <CardHeader className="text-lg">
          <CardTitle>Adres do zwrotów</CardTitle>
          <CardDescription>
            Tylko gdy wysyłasz paczkę inaczej niż przez Paczkomat.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div>
            <p>{returnsAddress.name}</p>
            <p>{returnsAddress.line1}</p>
            <p>
              <b>nr lokalu:</b> {returnsAddress.line2}
            </p>
            <p>
              {returnsAddress.postalCode} {returnsAddress.city}
            </p>
            <p>
              <b>nr tel.:</b> {companyData.phone}
            </p>
            <p>
              <b>email:</b> {companyData.email}
            </p>
          </div>
        </CardContent>
      </Card>

      <p className="mt-6">
        Masz pytanie? Napisz: {mail}. Możesz też zadzwonić:{" "}
        <a href={companyData.phoneHref}>{companyData.phone}</a>.
      </p>
    </section>
  );
}
