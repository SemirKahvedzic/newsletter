import { Button } from "@react-email/components";
import { emailTokens as t } from "../tokens";

type Props = { href: string; children: React.ReactNode };

export function CTAButton({ href, children }: Props) {
  return (
    <Button
      href={href}
      style={{
        backgroundColor: t.color.ink,
        color: t.color.porcelain,
        fontFamily: t.font.eyebrow,
        fontSize: 12,
        letterSpacing: "0.18em",
        textTransform: "uppercase",
        padding: "14px 28px",
        borderRadius: 0,
        textDecoration: "none",
        display: "inline-block",
      }}
    >
      {children}
    </Button>
  );
}
