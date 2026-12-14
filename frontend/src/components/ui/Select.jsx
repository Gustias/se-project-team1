import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./ui.css";

export default function Select({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select an option",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);

  const id = useId();

  const selectedIndex = options.findIndex(
    (option) => option.value === value
  );

  const selectedOption = options[selectedIndex];
  const SelectedIcon = selectedOption?.icon;

  useEffect(() => {
    function handleOutsideClick(event) {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );
    };
  }, []);

  useEffect(() => {
    if (open) {
      listRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (disabled) {
      setOpen(false);
    }
  }, [disabled]);

  function openMenu() {
    if (disabled || options.length === 0) return;

    setActiveIndex(Math.max(0, selectedIndex));
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function selectOption(option) {
    if (disabled || !option) return;

    closeMenu();
    onChange(option.value);
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openMenu();
    }
  }

  function handleListKeyDown(event) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) =>
          Math.min(index + 1, options.length - 1)
        );
        break;

      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => Math.max(index - 1, 0));
        break;

      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;

      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;

      case "Enter":
      case " ":
        event.preventDefault();
        selectOption(options[activeIndex]);
        break;

      case "Escape":
        event.preventDefault();
        closeMenu();
        break;

      case "Tab":
        setOpen(false);
        break;

      default:
        break;
    }
  }

  return (
    <div className="bc-select" ref={containerRef}>
      <span className="bc-select-label" id={`${id}-label`}>
        {label}
      </span>

      <button
        ref={triggerRef}
        type="button"
        className="bc-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => {
          if (open) {
            closeMenu();
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        {SelectedIcon && (
          <SelectedIcon size={16} aria-hidden="true" />
        )}

        <span id={`${id}-value`}>
          {selectedOption?.label ?? placeholder}
        </span>

        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`bc-select-chevron ${open ? "is-open" : ""}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          className="bc-select-menu"
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={`${id}-option-${activeIndex}`}
          onKeyDown={handleListKeyDown}
          onBlur={(event) => {
            if (!containerRef.current?.contains(event.relatedTarget)) {
              setOpen(false);
            }
          }}
        >
          {options.map((option, index) => {
            const Icon = option.icon;
            const selected = option.value === value;

            return (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={selected}
                className={[
                  "bc-select-option",
                  selected ? "is-selected" : "",
                  index === activeIndex ? "is-active" : "",
                ].filter(Boolean).join(" ")}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
              >
                {Icon && (
                  <Icon size={16} aria-hidden="true" />
                )}

                <span>{option.label}</span>

                {selected && (
                  <Check
                    size={16}
                    className="bc-select-check"
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}