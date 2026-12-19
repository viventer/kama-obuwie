import {
  Button,
  Column,
  Heading,
  Img,
  Link,
  Row,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";
import { formatDate, formatTime, pairs, zl } from "./format";
import type { ReturnEmail } from "./types";

// The pieces the wordings are built from. They hold no wording of their own beyond what must be the same in every
// version (labels of the statement, the shop's contact data), so a version is free to order and phrase its sections.

const SHOP_EMAIL = "kontakt@kama-obuwie.pl";
const SHOP_PHONE = "+48 664 097 737";

/** One section of the body: an optional heading and its content. */
export function Block({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <Section className="py-[20px] px-10">
      {title && (
        <Heading as="h2" className="mb-2 mt-0 text-[22px]">
          {title}
        </Heading>
      )}
      {children}
    </Section>
  );
}

export const P = ({ children }: { children: ReactNode }) => (
  <Text className="my-2 text-base">{children}</Text>
);

export const Muted = ({ children }: { children: ReactNode }) => (
  <Text className="my-2 text-[14px] text-secondary">{children}</Text>
);

/** The button of the one-time link. */
export function LinkButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Section className="text-center">
      <Button
        href={href}
        className="rounded-xs bg-primary px-6 py-[14px] text-[17px] font-medium text-white"
      >
        {children}
      </Button>
    </Section>
  );
}

/** The address of a link as text, for a mailbox that does not show the button. */
export const PlainLink = ({ href }: { href: string }) => (
  <Text className="my-2 break-all text-[13px] text-secondary">
    <Link href={href} className="text-secondary underline">
      {href}
    </Link>
  </Text>
);

export function CodeBox({ code }: { code: string }) {
  return (
    <Section className="my-2 rounded-xs bg-card py-3 text-center">
      <Text
        className="m-0 text-[34px] font-bold tracking-wider"
        style={{
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
          whiteSpace: "nowrap",
        }}
      >
        {code}
      </Text>
    </Section>
  );
}

export function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="my-2 pl-5 text-base">
      {steps.map((step, index) => (
        <li key={index} className="mb-1">
          {step}
        </li>
      ))}
    </ol>
  );
}

/** The reason or the explanation written by an employee. */
export const Quote = ({ children }: { children: ReactNode }) => (
  <Section className="my-2 border-0 border-l-[3px] border-solid border-primary bg-muted px-4 py-1">
    <Text className="my-2 text-base" style={{ whiteSpace: "pre-line" }}>
      {children}
    </Text>
  </Section>
);

const sizeAndQuantity = ({ size, quantity }: ReturnEmail["items"][number]) =>
  `${size ? `rozmiar ${size}, ` : ""}${pairs(quantity)}`;

/** The shoes with a thumbnail, without prices unless `prices`. */
export function ItemsList({
  items,
  prices = false,
}: {
  items: ReturnEmail["items"];
  prices?: boolean;
}) {
  return (
    <>
      {items.map((item, index) => (
        <Row key={index} className="mb-3 rounded-xs bg-card p-3">
          <Column className="w-[72px]">
            <Img
              src={item.thumbnail}
              alt={item.name}
              width={72}
              height={72}
              className="rounded-xs"
            />
          </Column>
          <Column className="pl-4 align-middle">
            <Text className="m-0 text-base font-medium">{item.name}</Text>
            <Text className="m-0 text-[14px] text-secondary">
              {sizeAndQuantity(item)}
              {prices && `, ${zl(item.value)}`}
            </Text>
          </Column>
        </Row>
      ))}
    </>
  );
}

/** Label on the left, value on the right. `total` is the last, bold row. */
export function Rows({
  rows,
  total,
}: {
  rows: [string, string][];
  total?: [string, string];
}) {
  return (
    <>
      {rows.map(([label, value]) => (
        <Row key={label}>
          <Column className="py-1">{label}</Column>
          <Column
            align="right"
            className="py-1"
            style={{ whiteSpace: "nowrap" }}
          >
            {value}
          </Column>
        </Row>
      ))}
      {total && (
        <Row className="mt-1">
          <Column className="border-0 border-t-2 border-solid border-primary/30 pt-2 text-[18px] font-bold">
            {total[0]}
          </Column>
          <Column
            align="right"
            className="border-0 border-t-2 border-solid border-primary/30 pt-2 text-[18px] font-bold"
            style={{ whiteSpace: "nowrap" }}
          >
            {total[1]}
          </Column>
        </Row>
      )}
    </>
  );
}

/**
 * The confirmation of the statement of withdrawal (Art. 30 ust. 4 of the consumer rights act): the order, the content
 * of the statement (the shoes and how many) and when we got it, in Polish time. Every version of both confirmation
 * e-mails has it, so the labels are the same in all of them. `lead` is the version's own sentence above the details.
 */
export function StatementBlock({
  title,
  lead,
  email,
  submittedAt,
}: {
  title: string;
  lead: ReactNode;
  email: ReturnEmail;
  submittedAt: string;
}) {
  return (
    <Block title={title}>
      <P>{lead}</P>
      <Rows
        rows={[
          [
            "Data i godzina otrzymania",
            `${formatDate(submittedAt)}, ${formatTime(submittedAt)} (czas polski)`,
          ],
          ["Zamówienie", email.orderNumber],
        ]}
      />
      <Text className="mb-2 mt-3 text-base font-medium">
        Treść oświadczenia: odstąpienie od umowy sprzedaży poniższych produktów
        z zamówienia nr {email.orderNumber}
      </Text>
      <ItemsList items={email.items} />
    </Block>
  );
}

/** E-mail first, the phone is extra (spec §3.7). */
export function Contact({
  title = "Masz pytania? Chętnie pomożemy",
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <Block title={title}>
      {children}
      <Text className="my-2 text-base">
        E-mail:{" "}
        <Link
          href={`mailto:${SHOP_EMAIL}`}
          className="text-text underline decoration-brand"
        >
          {SHOP_EMAIL}
        </Link>
      </Text>
      <Text className="my-2 text-[14px] text-secondary">
        Telefon: {SHOP_PHONE}
        <br />
        Pon.–pt. 8:00–16:30, sobota 8:00–13:30
      </Text>
    </Block>
  );
}
