import { useEffect, useRef, useState } from "react";
import {
  X,
  Search,
  BookOpen,
  Check,
  Plus,
} from "lucide-react";

import { client } from "../../api/index.js";
import { createBookClub } from "../../api/bookClubs.js";
import Button from "../../components/ui/Button.jsx";
import { VisibilityPicker } from "./ClubVisibility.jsx";
import useBookPickerSearch from "./useBookPickerSearch.js";

import "./CreateBookClubModal.css";

function SearchBookCover({ book, selected = false }) {
  const [failed, setFailed] = useState(false);

  const coverUrl = selected
    ? book.coverUrl
    : book.coverUrl?.replace(/-M\.jpg(?=$|\?)/, "-S.jpg");

  return (
    <div className="bc-picker-cover">
      {coverUrl && !failed ? (
        <img
          src={coverUrl}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <BookOpen size={20} strokeWidth={1.4} />
      )}
    </div>
  );
}

export default function CreateBookClubModal({
  onClose,
  onCreated,
}) {
  const dialogRef = useRef(null);
  const savingRef = useRef(false);

  const [name, setName] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedBook, setSelectedBook] = useState(null);

  const [saving, setSaving] = useState(false);

  const [submitError, setSubmitError] = useState("");

  const { books, searching, searched, searchError } =
    useBookPickerSearch(query, !selectedBook);

  const trimmedName = name.trim();

  const canSubmit =
    trimmedName.length >= 3 &&
    trimmedName.length <= 120 &&
    selectedBook !== null &&
    !saving;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function handleSelectBook(book) {
    setSelectedBook(book);
    setSubmitError("");
  }

  function handleChangeBook() {
    setSelectedBook(null);
    setQuery("");
    setSubmitError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!canSubmit || savingRef.current) return;

    savingRef.current = true;
    setSaving(true);
    setSubmitError("");

    let club;

    try {
      const savedBook = await client.createBook({
        externalId: selectedBook.externalId,
        isbn10: selectedBook.isbn10 ?? null,
        isbn13: selectedBook.isbn13 ?? null,
        title: selectedBook.title,
        author: selectedBook.author || null,
      });

      club = await createBookClub({
        name: trimmedName,
        bookId: savedBook.id,
        isPublic,
      });
    } catch (err) {
      setSubmitError(
        err.message || "Couldn't create your book club."
      );
      return;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }

    onCreated(club);
  }

  return (
    <dialog
      ref={dialogRef}
      className="bc-theme bc-create-dialog"
      aria-labelledby="bc-create-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!savingRef.current) onClose();
      }}
    >
      <form
        className="bc-create-form"
        onSubmit={handleSubmit}
      >
        <header className="bc-modal-header">
          <div>
            <h2 id="bc-create-title">
              Create a book club
            </h2>
            <p>
              Give your club a name and choose your
              first book.
            </p>
          </div>

          <button
            type="button"
            className="bc-modal-close"
            aria-label="Close dialog"
            disabled={saving}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="bc-modal-body">
          <div className="bc-form-field">
            <label htmlFor="bc-club-name">
              Club name
            </label>

            <input
              id="bc-club-name"
              type="text"
              placeholder="e.g. The Sunday Readers"
              value={name}
              minLength={3}
              maxLength={120}
              required
              autoFocus
              disabled={saving}
              onChange={(event) => {
                setName(event.target.value);
                setSubmitError("");
              }}
            />

            <div className="bc-field-hint">
              <span>At least 3 characters</span>
              <span>{name.length}/120</span>
            </div>
          </div>

          <VisibilityPicker
            value={isPublic}
            onChange={setIsPublic}
            disabled={saving}
          />

          <div className="bc-form-field">
            <label htmlFor="bc-book-search">
              First book
            </label>

            {selectedBook ? (
              <div className="bc-selected-book">
                <SearchBookCover
                  key={selectedBook.externalId}
                  book={selectedBook}
                  selected
                />

                <div className="bc-picker-book-info">
                  <strong>{selectedBook.title}</strong>

                  <span>
                    {selectedBook.author ||
                      "Unknown author"}
                  </span>

                  <span className="bc-selection-status">
                    <Check size={13} />
                    Selected
                  </span>
                </div>

                <button
                  type="button"
                  className="bc-text-button"
                  disabled={saving}
                  onClick={handleChangeBook}
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <div className="bc-picker-search">
                  <Search size={17} aria-hidden="true" />

                  <input
                    id="bc-book-search"
                    type="search"
                    placeholder="Search by title, author or ISBN"
                    value={query}
                    maxLength={100}
                    onChange={(event) =>
                      setQuery(event.target.value)
                    }
                  />
                </div>

                {searching ? (
                  <div
                    className="bc-picker-message"
                    role="status"
                  >
                    Searching books...
                  </div>
                ) : searchError ? (
                  <div
                    className="bc-picker-message bc-form-error"
                    role="alert"
                  >
                    {searchError}
                  </div>
                ) : searched && books.length === 0 ? (
                  <div className="bc-picker-message">
                    No books found. Try another search.
                  </div>
                ) : books.length > 0 ? (
                  <div className="bc-picker-results">
                    {books.map((book) => (
                      <button
                        type="button"
                        className="bc-picker-result"
                        key={book.externalId}
                        onClick={() =>
                          handleSelectBook(book)
                        }
                      >
                        <SearchBookCover book={book} />

                        <div className="bc-picker-book-info">
                          <strong>{book.title}</strong>

                          <span>
                            {book.author ||
                              "Unknown author"}
                            {book.year
                              ? ` · ${book.year}`
                              : ""}
                          </span>
                        </div>

                        <Plus
                          size={17}
                          className="bc-picker-add"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="bc-picker-message">
                    Search for the book your club
                    will read.
                  </div>
                )}
              </>
            )}
          </div>

          {submitError && (
            <p className="bc-form-error" role="alert">
              {submitError}
            </p>
          )}
        </div>

        <footer className="bc-modal-footer">
          <Button
            variant="secondary"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            loading={saving}
            disabled={!canSubmit}
          >
            {saving ? "Creating..." : "Create club"}
          </Button>
        </footer>
      </form>
    </dialog>
  );
}
