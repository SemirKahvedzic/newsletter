import { Section, Heading, Text, Img, Link } from "@react-email/components";
import { emailTokens as t } from "../tokens";

type Props = {
  category?: string | null;
  headline: string;
  blurb: string;
  imageUrl: string;
  imageAlt?: string;
  href: string;
};

export function StoryCard({ category, headline, blurb, imageUrl, imageAlt, href }: Props) {
  return (
    <Section style={{ padding: "32px 32px 16px" }}>
      <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
        <Img
          src={imageUrl}
          alt={imageAlt ?? headline}
          width={536}
          style={{
            width: "100%",
            height: "auto",
            display: "block",
            borderRadius: 2,
          }}
        />
      </Link>

      {category ? (
        <Text
          style={{
            fontFamily: t.font.eyebrow,
            fontSize: 10,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: t.color.champagne,
            margin: "20px 0 8px",
          }}
        >
          {category}
        </Text>
      ) : null}

      <Heading
        as="h2"
        style={{
          fontFamily: t.font.display,
          fontSize: 24,
          lineHeight: 1.2,
          color: t.color.ink,
          fontWeight: 700,
          margin: "0 0 12px",
        }}
      >
        <Link href={href} style={{ color: t.color.ink, textDecoration: "none" }}>
          {headline}
        </Link>
      </Heading>

      <Text
        style={{
          fontFamily: t.font.body,
          fontSize: 15,
          lineHeight: 1.6,
          color: t.color.ink,
          margin: "0 0 16px",
        }}
      >
        {blurb}
      </Text>

      <Link
        href={href}
        style={{
          fontFamily: t.font.eyebrow,
          fontSize: 12,
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: t.color.ink,
          textDecoration: "none",
          borderBottom: `1px solid ${t.color.champagne}`,
          paddingBottom: 2,
        }}
      >
        Read the story →
      </Link>
    </Section>
  );
}
