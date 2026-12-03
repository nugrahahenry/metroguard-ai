import { LucideIcon } from "lucide-react";

interface ViewHeaderProps {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  context?: string;
}

export function ViewHeader({ icon: Icon, eyebrow, title, description, context }: ViewHeaderProps) {
  return (
    <section className="view-header">
      <div className="view-header-copy">
        <div className="eyebrow"><Icon size={13} /> {eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {context && <div className="view-header-context">{context}</div>}
    </section>
  );
}
