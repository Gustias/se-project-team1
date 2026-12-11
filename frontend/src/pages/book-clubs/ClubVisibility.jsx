import { useId, useState } from "react";
import { Globe, Lock, Settings } from "lucide-react";

import { updateBookClubVisibility } from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";

import "./ClubVisibility.css";

const options = [
  {
    value: true,
    title: "Public club",
    description: "Anyone can discover and join this club.",
    icon: Globe,
  },
  {
    value: false,
    title: "Private club",
    description: "Only invited readers can join this club.",
    icon: Lock,
  },
];

export function VisibilityPicker({
  value,
  onChange,
  disabled = false,
}) {
  const groupName = useId();

  return (
    <fieldset
      className="bc-visibility-picker"
      disabled={disabled}
    >
      <legend>Club visibility</legend>

      {options.map((option) => {
        const Icon = option.icon;
        const selected = value === option.value;

        return (
          <label
            key={String(option.value)}
            className={`bc-visibility-option ${
              selected ? "bc-visibility-selected" : ""
            }`}
          >
            <Icon size={20} strokeWidth={1.6} />

            <span className="bc-visibility-copy">
              <strong>{option.title}</strong>
              <small>{option.description}</small>
            </span>

            <input
              type="radio"
              name={groupName}
              value={String(option.value)}
              checked={selected}
              onChange={() => onChange(option.value)}
            />
          </label>
        );
      })}
    </fieldset>
  );
}

export function VisibilityBadge({ isPublic }) {
  const Icon = isPublic ? Globe : Lock;

  return (
    <span
      className={`bc-visibility-badge ${
        isPublic ? "bc-visibility-public" : "bc-visibility-private"
      }`}
    >
      <Icon size={12} strokeWidth={1.8} />
      {isPublic ? "Public" : "Private"}
    </span>
  );
}

export function ClubVisibilitySettings({ club, onSaved }) {
  const [selected, setSelected] = useState(club.isPublic);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const changed = selected !== club.isPublic;

  async function handleSubmit(event) {
    event.preventDefault();

    if (!changed || saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await updateBookClubVisibility(club.id, selected);
      onSaved(selected);
      setSuccess("Club visibility updated.");
    } catch (err) {
      setError(
        err.message || "Couldn't update club visibility."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bc-details-panel">
      <div className="bc-panel-heading">
        <Settings size={18} strokeWidth={1.7} />
        <h2>Club settings</h2>
      </div>

      <form
        className="bc-visibility-settings"
        onSubmit={handleSubmit}
      >
        <VisibilityPicker
          value={selected}
          disabled={saving}
          onChange={(value) => {
            setSelected(value);
            setSuccess("");
            setError("");
          }}
        />

        <p className="bc-visibility-notice">
          Existing members will keep their access.
          Changing visibility revokes active unused invitations.
        </p>

        {error && (
          <p className="bc-visibility-error" role="alert">
            {error}
          </p>
        )}

        {success && (
          <p className="bc-visibility-success" role="status">
            {success}
          </p>
        )}

        <Button
          type="submit"
          disabled={!changed || saving}
          loading={saving}
        >
          Save changes
        </Button>
      </form>
    </section>
  );
}
