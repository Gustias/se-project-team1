import { useCallback, useEffect, useRef, useState } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  HttpTransportType,
  LogLevel,
} from "@microsoft/signalr";
import { BASE_URL } from "../../api/client.js";

const TYPING_PULSE_INTERVAL = 2000;
const TYPING_EXPIRY = 5000;

export default function useDiscussionLive(clubId, onChanged) {
  const connectionRef = useRef(null);
  const joinedRef = useRef(false);
  const lastPulseRef = useRef(0);
  const [typing, setTyping] = useState(() => new Map());

  useEffect(() => {
    let disposed = false;
    let retryTimer;
    let joining = false;
    const expiryTimers = new Map();
    const connection = new HubConnectionBuilder()
      .withUrl(`${BASE_URL}/api/hubs/book-club-discussions`, {
        transport: HttpTransportType.LongPolling,
        withCredentials: true,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(LogLevel.None)
      .build();

    connectionRef.current = connection;
    joinedRef.current = false;
    lastPulseRef.current = 0;
    setTyping(new Map());

    function changed() {
      if (!disposed) onChanged();
    }

    function removeTyping(connectionId) {
      clearTimeout(expiryTimers.get(connectionId));
      expiryTimers.delete(connectionId);
      if (disposed) return;
      setTyping((previous) => {
        if (!previous.has(connectionId)) return previous;
        const next = new Map(previous);
        next.delete(connectionId);
        return next;
      });
    }

    function receiveTyping(userId, userName, connectionId) {
      if (disposed) return;
      clearTimeout(expiryTimers.get(connectionId));
      expiryTimers.set(connectionId, setTimeout(() => {
        removeTyping(connectionId);
      }, TYPING_EXPIRY));
      setTyping((previous) => new Map(previous).set(connectionId, { userId, userName }));
    }

    function clearTyping() {
      for (const timer of expiryTimers.values()) clearTimeout(timer);
      expiryTimers.clear();
      if (!disposed) setTyping(new Map());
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
        if (!disposed) {
          joinedRef.current = true;
          changed();
        }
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

    function disconnected() {
      if (disposed) return;
      joinedRef.current = false;
      lastPulseRef.current = 0;
      clearTyping();
    }

    connection.on("DiscussionChanged", changed);
    connection.on("UserTyping", receiveTyping);
    connection.on("UserStoppedTyping", removeTyping);
    connection.onreconnecting(disconnected);
    connection.onreconnected(() => { void join(); });
    connection.onclose(() => {
      disconnected();
      scheduleRetry();
    });
    void connect();

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      clearTyping();
      connection.off("DiscussionChanged", changed);
      connection.off("UserTyping", receiveTyping);
      connection.off("UserStoppedTyping", removeTyping);
      if (connectionRef.current === connection) {
        connectionRef.current = null;
        joinedRef.current = false;
        lastPulseRef.current = 0;
      }
      void connection.stop().catch(() => {});
    };
  }, [clubId, onChanged]);

  const stopTyping = useCallback(() => {
    if (!lastPulseRef.current) return;
    lastPulseRef.current = 0;
    const connection = connectionRef.current;
    if (joinedRef.current && connection?.state === HubConnectionState.Connected) {
      void connection.invoke("SetTyping", false).catch(() => {});
    }
  }, []);

  const reportTyping = useCallback((value) => {
    if (!value.trim()) {
      stopTyping();
      return;
    }

    const connection = connectionRef.current;
    if (!joinedRef.current || connection?.state !== HubConnectionState.Connected) return;
    const now = Date.now();
    if (now - lastPulseRef.current < TYPING_PULSE_INTERVAL) return;
    lastPulseRef.current = now;
    void connection.invoke("SetTyping", true).catch(() => {});
  }, [stopTyping]);

  // A member may have multiple tabs open. Show their name only once.
  const typingUsers = [...new Map(
    [...typing.values()].map(({ userId, userName }) => [userId, userName])
  ).values()];

  return { typingUsers, reportTyping, stopTyping };
}
