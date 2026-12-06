
import { LoaderCircle } from "lucide-react";
import "./ui.css";

export default function Button({
  children,
  variant = "primary",
  size = "md",
  icon: Icon,
  loading = false,
  disabled = false,
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={[
        "bc-button",
        `bc-button--${variant}`,
        `bc-button--${size}`,
        className,
      ].filter(Boolean).join(" ")}
    >
      {loading ? (
        <LoaderCircle
          size={18}
          className="bc-spinner"
          aria-hidden="true"
        />
      ) : Icon ? (
        <Icon size={18} aria-hidden="true" />
      ) : null}

      {children}
    </button>
  );
}
