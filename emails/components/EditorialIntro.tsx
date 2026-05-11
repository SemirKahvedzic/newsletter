import { Section, Heading, Text } from "@react-email/components";
import { emailTokens as t } from "../tokens";

type Props = { headline?: string; body: string };

export function EditorialIntro({ headline = "The Editor's Letter", body }: Props) {
  const paragraphs = body.split(/\n\n+/).filter(Boolean);
  return (
    <Section style={{ padding: "48px 32px 32px" }}>
      <Text
        style={{
          fontFamily: t.font.eyebrow,
          fontSize: 11,
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          color: t.color.champagne,
          margin: "0 0 12px",
        }}
      >
        From the Editor
      </Text>
      <Heading
        as="h1"
        style={{
          fontFamily: t.font.display,
          fontSize: 32,
          lineHeight: 1.1,
          color: t.color.ink,
          fontWeight: 700,
          margin: "0 0 24px",
        }}
      >
        {headline}
      </Heading>
      {paragraphs.map((p, i) => (
        <Text
          key={i}
          style={{
            fontFamily: t.font.body,
            fontSize: 16,
            lineHeight: 1.65,
            color: t.color.ink,
            margin: "0 0 16px",
          }}
        >
          {p}
        </Text>
      ))}
    </Section>
  );
}
