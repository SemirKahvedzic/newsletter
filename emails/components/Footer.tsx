import { Section, Text, Link, Row, Column } from "@react-email/components";
import { emailTokens as t } from "../tokens";

type Props = { siteUrl: string; unsubscribeUrl?: string };

export function Footer({ siteUrl, unsubscribeUrl }: Props) {
  return (
    <Section
      style={{
        padding: "32px 32px 48px",
        borderTop: `1px solid ${t.color.mist}`,
        backgroundColor: t.color.porcelain,
      }}
    >
      <Row>
        <Column align="center">
          <Text
            style={{
              fontFamily: t.font.display,
              fontSize: 18,
              letterSpacing: "0.06em",
              color: t.color.ink,
              fontWeight: 700,
              margin: "0 0 16px",
            }}
          >
            ROARINGTON
          </Text>
          <Text
            style={{
              fontFamily: t.font.body,
              fontSize: 13,
              color: t.color.muted,
              margin: "0 0 20px",
            }}
          >
            <Link href={`${siteUrl}/instagram`} style={{ color: t.color.muted, marginRight: 16, textDecoration: "none" }}>
              Instagram
            </Link>
            <Link href={`${siteUrl}/youtube`} style={{ color: t.color.muted, marginRight: 16, textDecoration: "none" }}>
              YouTube
            </Link>
            <Link href={`${siteUrl}/x`} style={{ color: t.color.muted, textDecoration: "none" }}>
              X
            </Link>
          </Text>
          <Text
            style={{
              fontFamily: t.font.body,
              fontSize: 11,
              color: t.color.muted,
              margin: "0 0 8px",
              letterSpacing: "0.04em",
            }}
          >
            Roarington Editorial · Modena, Italy
          </Text>
          {unsubscribeUrl ? (
            <Text style={{ fontFamily: t.font.body, fontSize: 11, color: t.color.muted, margin: 0 }}>
              <Link href={unsubscribeUrl} style={{ color: t.color.muted }}>
                Unsubscribe
              </Link>
              {" · "}
              <Link href={`${siteUrl}/privacy`} style={{ color: t.color.muted }}>
                Privacy
              </Link>
            </Text>
          ) : null}
        </Column>
      </Row>
    </Section>
  );
}
