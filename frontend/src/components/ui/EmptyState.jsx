
import { BookOpen } from "lucide-react";

export default function EmptyState({
  icon: Icon = BookOpen,
  title,
  description,
  action,
}) {
  return (
    <div className="bc-empty-state">
      <div className="bc-empty-state__icon">
        <Icon size={32} strokeWidth={1.5} aria-hidden="true" />
      </div>

      <h3>{title}</h3>
      <p>{description}</p>

      {action && (
        <div className="bc-empty-state__action">
          {action}
        </div>
      )}
    </div>
  );
}
