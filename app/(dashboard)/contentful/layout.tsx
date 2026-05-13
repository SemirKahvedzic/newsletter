import { EnvironmentSwitcher } from "@/components/contentful/EnvironmentSwitcher";

export default function ContentfulLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <EnvironmentSwitcher />
      </div>
      {children}
    </div>
  );
}
