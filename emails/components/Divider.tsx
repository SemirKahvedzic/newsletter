import { Hr } from "@react-email/components";
import { emailTokens as t } from "../tokens";

export function Divider() {
  return (
    <Hr
      style={{
        border: "none",
        borderTop: `1px solid ${t.color.mist}`,
        margin: "32px 32px",
      }}
    />
  );
}
