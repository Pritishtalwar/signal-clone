"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";

import { WS_URL } from "../lib/api";
import type { SocketEvent } from "../types";

export function useSocket(
  token: string | null,
  onEvent: (event: SocketEvent) => void
) {
  const socketRef = useRef<WebSocket | null>(null);
  const handlerRef = useRef(onEvent);
  const readyRef = useRef(false);

  const [connected, setConnected] = useState(false);

  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!token) return;

    let stopped = false;
    let retryDelay = 1000;
    let retryTimer: ReturnType<typeof setTimeout>;

    function connect() {
      if (stopped) return;

      const socket = new WebSocket(WS_URL);
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(
          JSON.stringify({
            type: "auth",
            token,
          })
        );
      };

      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as SocketEvent;

          if (event.type === "ready") {
            readyRef.current = true;
            setConnected(true);
            retryDelay = 1000;
          }

          handlerRef.current(event);
        } catch (error) {
          console.error("Invalid socket event", error);
        }
      };

      socket.onerror = () => {
        socket.close();
      };

      socket.onclose = (event) => {
        readyRef.current = false;
        setConnected(false);

        if (stopped) return;

        if (event.code === 4401) {
          window.dispatchEvent(
            new Event("signal:unauthorized")
          );
          return;
        }

        if (event.code === 4403) return;

        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      };
    }

    connect();

    const heartbeat = setInterval(() => {
      if (
        readyRef.current &&
        socketRef.current?.readyState === WebSocket.OPEN
      ) {
        socketRef.current.send(
          JSON.stringify({ type: "ping" })
        );
      }
    }, 25000);

    return () => {
      stopped = true;
      readyRef.current = false;
      clearTimeout(retryTimer);
      clearInterval(heartbeat);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [token]);

  const send = useCallback(
    (event: Record<string, unknown>): boolean => {
      if (
        !readyRef.current ||
        socketRef.current?.readyState !== WebSocket.OPEN
      ) {
        return false;
      }

      socketRef.current.send(JSON.stringify(event));
      return true;
    },
    []
  );

  return {
    connected: Boolean(token) && connected,
    send,
  };
}
