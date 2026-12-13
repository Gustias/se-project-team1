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

      {publishers.length > 0 && (
        <div className="bc-book-information">
          <h2>Book information</h2>

          <dl className="bc-book-information-grid">
              <div>
                <dt>Publishers</dt>
                <dd>{publishers.join(", ")}</dd>
              </div>
          </dl>
        </div>
      )}
    </section>
  );
}

export default BookOverview;
