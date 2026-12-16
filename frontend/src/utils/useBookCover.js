import { useEffect, useState } from "react";
import { client } from "../api/index.js";
import { getBookCoverUrl, getCoverWorkId, getWorkCoverUrl } from "./bookCover.js";

export function useBookCover(book) {
  const [failedUrls, setFailedUrls] = useState([]);
  const [workResult, setWorkResult] = useState(null);
  const workId = getCoverWorkId(book.externalId);
  const candidate = getBookCoverUrl(book, failedUrls);
  const resolved = workResult?.workId === workId ? workResult : null;
  const needsWork = !candidate && Boolean(workId) && !resolved;

  useEffect(() => {
    if (!needsWork) return;

    const controller = new AbortController();
    client.getWork(workId, controller.signal)
      .then((work) => {
        if (!controller.signal.aborted) {
          setWorkResult({ workId, url: getWorkCoverUrl(work) });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setWorkResult({ workId, url: null });
        }
      });

    return () => controller.abort();
  }, [needsWork, workId]);

  const workUrl = resolved?.url;
  const coverUrl = candidate ?? (workUrl && !failedUrls.includes(workUrl) ? workUrl : null);

  function onCoverError() {
    if (coverUrl) {
      setFailedUrls((previous) => previous.includes(coverUrl)
        ? previous
        : [...previous, coverUrl]);
    }
  }

  return { coverUrl, onCoverError, loadingCover: needsWork };
}
