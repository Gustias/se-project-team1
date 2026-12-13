import { useOutletContext } from "react-router-dom";
import { descriptionText } from "./BookPage.jsx";

function BookOverview() {
  const { book } = useOutletContext();
  const description = descriptionText(book?.description);
  const publishers = book?.publishers ?? [];

  if (!book) return null;

  return (
    <section className="bc-book-section">
      <h2>About this book</h2>

      {description ? (
        <p className="bc-book-description">{description}</p>
      ) : (
        <p className="bc-book-meta">No description available.</p>
      )}

      {(book.isbn13 || book.isbn10 || publishers.length > 0) && (
        <div className="bc-book-information">
          <h2>Book information</h2>

          <dl className="bc-book-information-grid">
            {book.isbn13 && (
              <div>
                <dt>ISBN-13</dt>
                <dd>{book.isbn13}</dd>
              </div>
            )}

            {book.isbn10 && (
              <div>
                <dt>ISBN-10</dt>
                <dd>{book.isbn10}</dd>
              </div>
            )}

            {publishers.length > 0 && (
              <div>
                <dt>Publishers</dt>
                <dd>{publishers.join(", ")}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </section>
  );
}

export default BookOverview;
