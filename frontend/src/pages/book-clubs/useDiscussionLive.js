import { useEffect, useRef } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  HttpTransportType,
  LogLevel,
} from "@microsoft/signalr";
import { BASE_URL } from "../../api/client.js";

export default function useDiscussionLive(clubId, onChanged) {
  const connectionRef = useRef(null);

  useEffect(() => {
    let disposed = false;
    let retryTimer;
    let joining = false;
    const connection = new HubConnectionBuilder()
      .withUrl(`${BASE_URL}/api/hubs/book-club-discussions`, {
        transport: HttpTransportType.LongPolling,
        withCredentials: true,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(LogLevel.None)
      .build();

    connectionRef.current = connection;

    function changed() {
      if (!disposed) onChanged();
    }

    function scheduleRetry() {
      if (disposed || retryTimer != null) return;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void connect();
      }, 10000);
    }

    async function join() {
      if (disposed || joining || connection.state !== HubConnectionState.Connected) return;
      joining = true;
      try {
        await connection.invoke("JoinDiscussion", clubId);
        // Catch comments posted during the initial connection or a reconnect.
        changed();
      } catch {
        if (!disposed) scheduleRetry();
      } finally {
        joining = false;
      }
    }

    async function connect() {
      if (disposed) return;
      try {
        if (connection.state === HubConnectionState.Disconnected) {
          await connection.start();
        }
        if (!disposed) await join();
      } catch {
        scheduleRetry();
      }
    }

    connection.on("DiscussionChanged", changed);
    connection.onreconnected(() => { void join(); });
    connection.onclose(scheduleRetry);
    void connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      connection.off("DiscussionChanged", changed);
      if (connectionRef.current === connection) connectionRef.current = null;
      void connection.stop().catch(() => {});
    };
  }, [clubId, onChanged]);
}
