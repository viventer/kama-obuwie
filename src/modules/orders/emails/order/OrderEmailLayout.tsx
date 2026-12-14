import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Tailwind,
} from "@react-email/components";
import type { ReactNode } from "react";
import EmailFooter from "../EmailFooter";
import EmailHeader from "../EmailHeader";

// The colors of the light theme in globals.css.
const emailTailwindConfig = {
  theme: {
    extend: {
      colors: {
        background: "#e9edf0",
        foreground: "#1b1f22",
        text: "#1b1f22",
        primary: {
          DEFAULT: "#2e5e90",
          foreground: "#ffffff",
        },
        secondary: {
          DEFAULT: "#6b7280",
          foreground: "#ffffff",
        },
        accent: {
          DEFAULT: "#3b79b8",
          foreground: "#ffffff",
        },
        card: {
          DEFAULT: "#dae0e7",
          foreground: "#1b1f22",
        },
        muted: {
          DEFAULT: "#f3f4f6",
          foreground: "#6b7280",
        },
        border: "#d1d5db",
        input: "#ffffff",
        ring: "#2e5e90",
        destructive: {
          DEFAULT: "#d64545",
          foreground: "#ffffff",
        },
        success: {
          DEFAULT: "#79b83b",
          foreground: "#ffffff",
        },
        brand: "#3b79b8",
      },
    },
  },
};

export const Divider = () => <Hr className="border m-0 border-primary/30" />;

/** The frame of every order e-mail. `preview` is the line the mailbox shows next to the subject. */
export default function OrderEmailLayout({
  preview,
  heading,
  description,
  children,
}: {
  preview: string;
  heading: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Html>
      <Head />
      <Tailwind config={emailTailwindConfig}>
        <Body className="font-[ubuntu,roboto,arial,sans-serif] text-text text-base">
          <Preview>{preview}</Preview>
          <Container className="my-[10px] mx-auto w-[600px] max-w-full border-2 border-primary rounded-xs">
            <EmailHeader headingText={heading} descriptionText={description} />
            <Divider />
            {children}
            <Divider />
            <EmailFooter />
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
